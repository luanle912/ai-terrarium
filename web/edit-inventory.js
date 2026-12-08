// The builder's inventory (docs/specs/2026-11-20-island-builder-design.md §7, §10): what can be put on the island, by
// group, each piece with its picture, its name and how many the island holds over its max (Catalog.maxOf by
// size); a piece greyed, saying why, when a limit stops it (its group's, its own, the total) or its event is off.
// React elements through h(); the office's builder state (host.edit, web/office-build.js) is read, never kept here.
//   EditInventory.groups({ doc, events })  [{ id, items: [cell] }]: office, pantry, outdoor, scenery (the lake, the
//                     mountain, the falls, the pavilion and the fishing chair, GĐ4b Q14), build, block, and event while
//                     the event is on (or winter, for the snowman: a piece's `when`, R6) or the document holds one of
//                     its pieces; cell = { def, group, n, max, off, why, note }: n the document's items of it (hidden
//                     ones too, as limit.item counts), why the issue that greys it ({ code, args }: limit.<group>,
//                     limit.item, limit.total, event.hidden, when.hidden for a season's piece out of season), note the
//                     line a place with people's or animals' life says (it works only where it is placed). Only
//                     movable, placeable pieces the editor puts down. The build group (GĐ3 Task 15, BUILD in its order)
//                     holds what goes into or onto the shell: the doors, the windows of three sizes, the pieces hung on
//                     the walls (put up on the edge under the pointer, web/edit-tools.js), the bookshelf, the stairs
//                     and the zone sign; no other hung piece is offered. A counter-top piece (layer 'top': the espresso
//                     machine, the desk lamp) goes into a free slot of a table, a counter or a shelf, its note says so.
//                     An event's pieces (the big tree, the church) are the event group's; they stand only on their own
//                     cell, so a click puts one there.
//   EditInventory.grid(group, { thumb, active, onPick, marks })  the group's cells (thumb(def) a picture's URL or
//                     null; marks: def id -> { at, len }, the search's match marked in the name)
//   EditInventory.panel(host)  the panel while building (docs/specs/2026-12-07-build-panel-ux-design.md §1, §2): the
//                     search box; then either the zones (web/edit-shelves.js: a tab each, host.buildTab), the zone's
//                     shelves (a chip each, "All" first, host.buildShelf) and the cards under a title per shelf; or,
//                     while the box holds text, the count, the results under a title per shelf, the best first; the
//                     notes. The same element while nothing it shows changed (React then leaves it alone: no render
//                     per pointer move)
//   EditInventory.search(host, text, ime)  the search text kept in host.buildFind (in the panel's render key,
//                     redrawn); the text searched (host.buildFindQ) with it, except while an input method composes
//                     (ja, zh, ko, th: ime true, from compositionstart to compositionend, T2 review 5), when it stays
//   EditInventory.find(gs, text) / hits(gs, text)  the cells the text finds in every group, best first
//                     (EditShelves.find: a word of the name, of the id, of the shelf's keywords; no case, no marks,
//                     đ is d, widths folded) / with their rank and the match in the name; text empty: null
//   EditInventory.view(host)  { zone, shelf, cells }: what the panel shows without a search (the foot's limits)
//   EditInventory.onPlaces(host)  whether it shows the places: the Outdoor zone open on all its shelves or on Places,
//                     or the search's results hold a place (PO 01/12: the dock's marker, web/edit-overlay.js, shows
//                     then)
//   It lies in the builder's panel (web/edit-panel.js, R9 Task 2).
// The pictures are web/edit-thumb.js's.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutRules } from './layout-rules.js';
import { SceneLayout } from './scene-layout.js';
import { EditText } from './edit-text.js';
import { EditThumb } from './edit-thumb.js';
import { EditKeys } from './edit-keys.js';
import { EditShelves } from './edit-shelves.js';
import { EditIcons } from './edit-icons.js';
import { h } from './office-scene.js';

const GROUPS = ['office', 'pantry', 'outdoor', 'scenery', 'build', 'block', 'event'];
// the build group, in this order (taken out of their catalogue groups)
const BUILD = Object.freeze([
  ...['door.plain', 'door.glass', 'door.exit', 'wall.window-small', 'wall.window', 'wall.window-wide'],
  ...['clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'bookshelf.one', 'stairs', 'sign.zone'],
  ...['aircon', 'painting', 'wall-shelf', 'wall-tv', 'bar-shelf'],
  ...['kanban-board', 'acoustic-panel', 'neon-code', 'status-wall'],
  ...['chalkboard-menu', 'cafe-awning', 'wall-tapestry', 'window-curtains', 'wall-sconce'],
  ...['shinden.shitomido', 'shinden.shoji-door', 'shinden.sudare', 'shinden.kakejiku', 'shinden.ranma',
    'shinden.lantern-wall'],
]);
// Kinds the catalogue keeps for the documents that hold one, no longer offered (GĐ5 FW5 R4: their art straddled their
// cells): the double planter (its three plants one to a cell instead: plant.fern, plant.grass, plant.tree), the
// two-cell bookshelf (bookshelf.one), the kitchen island (island-bar; the default's own stays where it stands)
const RETIRED = Object.freeze(['plants', 'bookshelf', 'pantry.island']);
// The places whose life runs only where they are placed: no bench, nobody rests outside; no igloo, no bears...
const NOTE = {
  bench: () => tr('build.place.bench'),
  igloo: () => tr('build.place.igloo'),
  'block.smoking': () => tr('build.place.smoking'),
  'block.kennel': () => tr('build.place.kennel'),
  'lamp.desk': () => tr('build.place.desk'),
  // the stairs go down from a raised floor's edge, nowhere else (layout-rules-shell.js stairs.side, stairs.edge)
  stairs: () => tr('build.place.stairs'),
  // people bathe and the ducks swim only where a lake is; nothing stands in a mountain's shadow; a falls stands on a
  // lake's water whose +y side is the sea (layout-rules-scenery.js falls.shore)
  'scenery.lake.l': () => tr('build.place.lake'),
  'scenery.mountain.l': () => tr('build.place.mountain'),
  'scenery.lake.s': () => tr('build.place.lake'),
  'scenery.mountain.s': () => tr('build.place.mountain'),
  'scenery.falls': () => tr('build.place.falls'),
  // a pavilion on a lake's open water with a line of stones to the bank, one a lake; a fishing chair is a place to
  // fish only while it faces a lake's water (GĐ4b Q7, Q8)
  pavilion: () => tr('build.place.pavilion'),
  'fishing-chair': () => tr('build.place.fishing'),
};
const noteOf = def =>
  NOTE[def.id]
    ? NOTE[def.id]()
    : def.layer === 'top'
      ? tr('build.place.top')
      : def.layer === 'mount'
        ? tr('build.place.wall')
        : null;
const CELL_W = 78,
  GOLD = '#ffd166',
  { W: THUMB_W, H: THUMB_H } = EditThumb;

// The definitions the inventory offers, by group, in the catalogue's order (made once: the catalogue is fixed).
let byGroup = null;
const SCENERY_ORDER = Object.freeze([
  'scenery.lake.l',
  'scenery.lake.s',
  'scenery.mountain.l',
  'scenery.mountain.s',
  'scenery.falls',
  'pavilion',
  'fishing-chair',
]);
function defs() {
  if (byGroup) return byGroup;
  byGroup = new Map(GROUPS.map(g => [g, []]));
  for (const id of BUILD) {
    const d = Catalog.get(id);
    if (d && Catalog.placeable(d) && d.movable) byGroup.get('build').push(d);
  }
  for (const d of Catalog.all()) {
    if (!Catalog.placeable(d) || !(d.movable || d.event) || d.layer === 'mount' || BUILD.includes(d.id)) continue;
    if (RETIRED.includes(d.id)) continue;
    const g = d.event ? 'event' : d.group;
    if (byGroup.has(g)) byGroup.get(g).push(d);
  }
  // the "Lakes & mountains" tab in the plan's order (GĐ4b Q14); a scenery piece not listed goes after them
  const rank = d => (SCENERY_ORDER.includes(d.id) ? SCENERY_ORDER.indexOf(d.id) : SCENERY_ORDER.length);
  byGroup.get('scenery').sort((a, b) => rank(a) - rank(b));
  return byGroup;
}

// The limit that stops one more of def, or null.
function whyOff(def, n, counts, events, L, size) {
  if (!Catalog.shownIn(def, events)) {
    // (a piece of a season's too, the snowman: "only in winter or during an event", R6)
    const w = Catalog.whenOf(def),
      season = w.find(k => Catalog.SEASONS.includes(k));
    return season ? { code: 'when.hidden', args: { season } } : { code: 'event.hidden', args: { event: w[0] } };
  }
  if (def.limit !== 'total' && (counts[def.limit] || 0) >= L[def.limit])
    return { code: 'limit.' + def.limit, args: { max: L[def.limit] } };
  if (n >= Catalog.maxOf(def, size)) return { code: 'limit.item', args: { max: Catalog.maxOf(def, size) } };
  if ((counts.total || 0) >= L.total) return { code: 'limit.total', args: { max: L.total } };
  return null;
}

// Worked out once per document (and events): O(items).
let memo = { doc: null, events: null, out: null };
function groups({ doc, events = [] }) {
  if (memo.doc === doc && memo.events === events) return memo.out;
  const counts = LayoutRules.counts(doc),
    L = Catalog.limitsOf(doc.size),
    per = new Map(),
    hid = new Map();
  let held = false;
  for (const it of doc.items) {
    per.set(it.d, (per.get(it.d) || 0) + 1);
    if (it.hide) hid.set(it.d, (hid.get(it.d) || 0) + 1);
    if (!held && Catalog.get(it.d) && Catalog.whenOf(Catalog.get(it.d))) held = true;
  }
  const out = [];
  for (const [id, list] of defs()) {
    if (id === 'event' && !held && !list.some(d => Catalog.whenOf(d) && Catalog.shownIn(d, events))) continue;
    if (!list.length) continue;
    const items = list.map(def => {
      const n = per.get(def.id) || 0,
        why = whyOff(def, n, counts, events, L, doc.size);
      // the card counts what is drawn; a hidden one (the default's fishing chair, dashed in the builder, GĐ4b Q8)
      // is said apart, as it still counts toward the max: "0/3 +1 hidden" (Task 10)
      return {
        def,
        group: id,
        n: n - (hid.get(def.id) || 0),
        hidden: hid.get(def.id) || 0,
        max: Catalog.maxOf(def, doc.size),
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
const count = c =>
  c.hidden
    ? tr('build.countHidden', { n: String(c.n), max: String(c.max), h: String(c.hidden) })
    : tr('build.count', { n: String(c.n), max: String(c.max) });
const MARK_STYLE = { background: 'rgba(255, 209, 102, 0.22)', color: GOLD, padding: 0 };
// the name, its matched part marked (m: { at, len } in the name, from the search)
function marked(name, m) {
  if (!m || m.at < 0 || !m.len) return name;
  return [
    name.slice(0, m.at),
    h('mark', { key: 'm', style: MARK_STYLE }, name.slice(m.at, m.at + m.len)),
    name.slice(m.at + m.len),
  ];
}
function cell(c, { thumb: pic, active, onPick, marks }) {
  const name = CatalogNames.name(c.def.id),
    why = c.why ? EditText.issue(c.why) : null,
    hidNote = c.hidden ? tr('build.hiddenNote', { h: String(c.hidden) }) : null,
    title = [name + ' · ' + count(c), hidNote, why, c.note].filter(Boolean).join('\n'),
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
      onClick: e => !c.off && onPick && onPick(c, e),
      style: {
        width: '100%',
        minWidth: 0,
        padding: '3px 2px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 1,
        opacity: c.off ? 0.4 : 1,
        cursor: c.off ? 'not-allowed' : 'pointer',
        outline: on ? '2px solid ' + GOLD : 'none',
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
          maxWidth: '100%',
          overflow: 'hidden',
          textAlign: 'center',
          overflowWrap: 'anywhere',
        },
      },
      marked(name, marks && marks.get(c.def.id)),
    ),
    h(
      'span',
      { style: { fontSize: 9, color: c.off ? '#ff8b8f' : 'var(--muted)' } },
      // (a season's piece out of its season says so on the card)
      c.why && c.why.code === 'when.hidden' ? tr('build.card.offseason') : count(c),
    ),
  );
}
// the cards, as many to a row as fit CELL_W each (four in the panel's 340 px middle, three when a scrollbar or a
// narrower panel leaves less)
const GRID = { display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${CELL_W}px, 1fr))`, gap: 4 };
function grid(group, opts) {
  return h(
    'div',
    { style: GRID },
    group.items.map(c => cell(c, opts)),
  );
}
// a shelf's title over its cards: its icon, its name, how many
function shelfHead(id, n, first) {
  return h(
    'div',
    {
      key: 'head-' + id,
      'data-shelf-head': id,
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 10,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        color: 'var(--muted)',
        borderTop: first ? 'none' : '1px solid var(--border)',
        paddingTop: first ? 0 : 6,
      },
    },
    EditIcons.icon(EditShelves.SHELVES.find(s => s.id === id).icon, 12),
    h('span', { style: { flex: '1 1 auto' } }, EditShelves.name(id)),
    h('span', null, String(n)),
  );
}
function sections(shelves, opts) {
  return shelves.flatMap((s, i) => [
    shelfHead(s.shelf, s.items.length, i === 0),
    h('div', { key: 'grid-' + s.shelf }, grid({ items: s.items }, opts)),
  ]);
}

// (in the builder's panel's flow: the zones, the shelves, the cards)
const PANEL = { display: 'flex', flexDirection: 'column', gap: 6, width: '100%' };
// A click: the piece taken up to place (again: put back). An event's piece too: every one is movable (GĐ4b D15).
// A click on a card picks it, a click on the card being placed puts it down (esc). By the keyboard (Enter, Space: a
// click whose detail is 0) the card is picked, or kept, and its ghost shown in the middle of the view at once
// (host.buildGhostMid, GĐ5 Task 10 fix round 1): never a pick with no ghost, never a silent toggle off.
function pick(host, c, e) {
  const def = c.def,
    s = host.edit,
    on = s.tool === 'place' && s.placing && s.placing.d === def.id;
  if (e && e.detail === 0 && host.buildGhostMid) {
    if (!on) host.buildDo({ type: 'pick', d: def.id });
    return host.buildGhostMid();
  }
  if (on) host.buildDo({ type: 'esc' });
  else host.buildDo({ type: 'pick', d: def.id });
}
// Whether an event brings new pieces to the user's own island (on the default the game stands them itself): the
// Event tab's dot and "New for the event", and the Build button's badge (US-43, web/edit-ui.js). A season carried in
// the events (winter, for the snowman: SceneLayout.occasions) is no event.
const eventNew = (events = SceneLayout.events()) => events.some(k => !Catalog.SEASONS.includes(k)) && SceneLayout.own();
// ---- search (R9 Task 2; by word and keyword, docs/specs/2026-12-07-build-panel-ux-design.md §2) ----
const norm = EditShelves.norm;
const nameOf = def => CatalogNames.name(def.id);
// the search's hits, best first ({ c, rank, at, len }), every group's; null for no text
const hits = (gs, text) =>
  EditShelves.find(
    gs.flatMap(g => g.items),
    text,
    nameOf,
  );
// the cells it finds, best first (a name's word first, then an id's word, then a shelf's keyword); null for no text
function find(gs, text) {
  const r = hits(gs, text);
  return r && r.map(x => x.c);
}
function search(host, text, ime = false) {
  host.buildFind = String(text || '');
  if (!ime) host.buildFindQ = host.buildFind;
  host.buildUi(true);
}
// the text searched: the box's, but while an input method composes the one before it began
const queryOf = host => (host.buildFindIme ? host.buildFindQ || '' : host.buildFind || '');
const FOCUS = { preventScroll: true };
// Esc in the box: the text first, then the focus back to the stage
function findKey(host, e) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  e.stopPropagation();
  if (host.buildFind) return search(host, '');
  const st = host.stageEl;
  if (st && st.focus) st.focus(FOCUS);
}
const FIND_BOX = {
  padding: '5px 6px',
  fontSize: 12,
  flex: '1 1 auto',
  minWidth: 0,
  border: 0,
  background: 'none',
  color: 'inherit',
  outline: 'none',
};
function findBox(host, find) {
  return h(
    'label',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '0 8px',
        border: '1px solid ' + (find ? GOLD : 'var(--border)'),
        borderRadius: 6,
        color: find ? GOLD : 'var(--muted)',
      },
    },
    EditIcons.icon('search', 14),
    h('input', {
      type: 'text',
      'data-find': '',
      value: find,
      placeholder: tr('build.find'),
      'aria-label': tr('build.find'),
      autoComplete: 'off',
      spellCheck: false,
      onChange: e => search(host, e.target.value, !!host.buildFindIme),
      onKeyDown: e => findKey(host, e),
      onCompositionStart: () => {
        host.buildFindIme = true;
        host.buildFindQ = host.buildFind || '';
      },
      onCompositionEnd: e => {
        host.buildFindIme = false;
        search(host, e.target.value);
      },
      style: FIND_BOX,
    }),
  );
}

// ---- the zones and the shelves (docs/specs/2026-12-07-build-panel-ux-design.md §1) ----
// a tab kept from before the zones (a group's id) opens its zone on the shelf it became
const OLD_SHELF = { pantry: 'kitchen', outdoor: 'garden', scenery: 'scenery', block: 'places' };
// The cells of the document's groups by zone, the zones that have any (the event's only while the event group shows)
function zonesOf(gs) {
  const by = new Map(EditShelves.ZONES.map(z => [z, []]));
  for (const g of gs) for (const c of g.items) by.get(EditShelves.zoneOf(EditShelves.shelfOf(c.def))).push(c);
  return EditShelves.ZONES.filter(z => by.get(z).length).map(z => ({ zone: z, shelves: EditShelves.sort(by.get(z)) }));
}
// The zone and the shelf open: host.buildTab (a zone; an old group's id read as its zone and shelf), host.buildShelf
// (a shelf of that zone, null for all of them; never set: an old tab's shelf); a zone the document no longer has falls
// back to the first
function where(host, zs) {
  const t = host.buildTab,
    ids = zs.map(z => z.zone);
  let zone = EditShelves.zoneOfGroup(t),
    shelf = host.buildShelf !== undefined ? host.buildShelf : OLD_SHELF[t] || null;
  if (!ids.includes(zone)) (zone = ids[0]), (shelf = null);
  const z = zs.find(q => q.zone === zone);
  if (shelf && !(z && z.shelves.some(s => s.shelf === shelf))) shelf = null;
  return { zone, shelf, shelves: z ? (shelf ? z.shelves.filter(s => s.shelf === shelf) : z.shelves) : [] };
}
const goZone = (host, zone) => {
  host.buildFind = host.buildFindQ = '';
  host.buildTab = zone;
  host.buildShelf = null;
  host.buildUi(true);
};
const goShelf = (host, zone, shelf) => {
  host.buildTab = zone;
  host.buildShelf = shelf;
  host.buildUi(true);
};
// (the icon over the name: four names side by side do not fit 340 px in Vietnamese or Spanish, seen in the browser)
const TAB = {
  height: 38,
  border: 0,
  borderRadius: 5,
  fontSize: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 2px',
  minWidth: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
};
// The zones, one tab each (Tab and Shift+Tab walk them, EditKeys.catStep; past the first or last the focus leaves)
function zoneTabs(host, zs, zone, fresh) {
  const ids = zs.map(z => z.zone);
  return h(
    'div',
    {
      role: 'tablist',
      'aria-label': tr('build.inventory'),
      style: {
        display: 'grid',
        gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))`,
        gap: 3,
        padding: 3,
        border: '1px solid var(--border)',
        borderRadius: 7,
      },
    },
    ids.map(id => {
      const on = id === zone,
        label = EditShelves.zoneName(id) + (id === 'event' && fresh ? ' •' : '');
      return h(
        'button',
        {
          key: id,
          role: 'tab',
          'data-zone': id,
          'aria-selected': on,
          title: label,
          className: 'btn' + (on ? ' btn-active' : ''),
          style: { ...TAB, fontWeight: on ? 700 : 400 },
          onClick: () => goZone(host, id),
          onKeyDown: e => {
            const to = EditKeys.catStep(ids, id, e);
            if (!to) return;
            e.preventDefault();
            const row = e.currentTarget && e.currentTarget.parentNode,
              b = row && row.querySelector ? row.querySelector('[data-zone="' + to + '"]') : null;
            goZone(host, to);
            if (b && b.focus) b.focus(FOCUS);
          },
        },
        EditIcons.icon(EditShelves.ZONE_ICON[id], 13),
        h('span', { style: { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' } }, label),
      );
    }),
  );
}
const CHIP = {
  height: 22,
  padding: '0 7px',
  borderRadius: 11,
  fontSize: 10,
  display: 'inline-flex',
  gap: 4,
  alignItems: 'center',
  whiteSpace: 'nowrap',
};
// The zone's shelves, "All" first: a chip each, the one open gold (none when the zone has one shelf)
function chips(host, z, shelf) {
  if (!z || z.shelves.length < 2) return null;
  const chip = (id, label, n) => {
    const on = (id || null) === shelf;
    return h(
      'button',
      {
        key: id || 'all',
        'data-shelf': id || 'all',
        'aria-pressed': on,
        className: 'btn' + (on ? ' btn-active' : ''),
        style: CHIP,
        onClick: () => goShelf(host, z.zone, id || null),
      },
      label,
      n != null ? h('span', { style: { opacity: 0.65 } }, String(n)) : null,
    );
  };
  return h(
    'div',
    { role: 'group', 'aria-label': EditShelves.zoneName(z.zone), style: { display: 'flex', flexWrap: 'wrap', gap: 4 } },
    chip(null, tr('build.shelf.all'), null),
    // (the chips without their icons, which the shelves' titles carry: fewer lines)
    z.shelves.map(s => chip(s.shelf, EditShelves.name(s.shelf), s.items.length)),
  );
}
function notesOf(items) {
  // one line per note: the pieces sharing one (the counter-top ones) named together
  const notes = [];
  for (const c of items) {
    if (!c.note) continue;
    const n = notes.find(q => q.note === c.note);
    if (n) n.names.push(CatalogNames.name(c.def.id));
    else notes.push({ note: c.note, names: [CatalogNames.name(c.def.id)] });
  }
  return notes.length
    ? h(
        'ul',
        { style: { margin: 0, paddingLeft: 14, fontSize: 10, color: 'var(--muted)' } },
        notes.map(c => h('li', { key: c.note }, c.names.join(', ') + ': ' + c.note)),
      )
    : null;
}
function panel(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const events = s.events,
    gs = groups({ doc: s.draft, events }),
    tab = host.buildTab,
    shelfK = host.buildShelf,
    active = s.tool === 'place' && s.placing ? s.placing.d : null,
    fresh = eventNew(events),
    lang = tr('build.inventory'),
    text = host.buildFind || '',
    q = queryOf(host),
    m = host.invEl;
  if (m && m.gs === gs && m.tab === tab && m.shelf === shelfK && m.active === active && m.fresh === fresh)
    if (m.look === host.look && m.lang === lang && m.text === text && m.q === q) return m.el;
  const found = hits(gs, q),
    zs = zonesOf(gs),
    at = where(host, zs),
    marks = new Map((found || []).filter(x => x.at >= 0).map(x => [x.c.def.id, x])),
    opts = { thumb: def => EditThumb.of(host, def), active, onPick: (c, e) => pick(host, c, e), marks };
  // the results by shelf (the shelf of the best hit first), or the zone's shelves open
  const order = [];
  for (const x of found || [])
    if (!order.includes(EditShelves.shelfOf(x.c.def))) order.push(EditShelves.shelfOf(x.c.def));
  const shelves = found
      ? order.map(id => ({ shelf: id, items: found.filter(x => EditShelves.shelfOf(x.c.def) === id).map(x => x.c) }))
      : at.shelves,
    shown = shelves.flatMap(x => x.items);
  // the pictures shown not painted yet: all in one go, before a card asks for its own (D11)
  EditThumb.batch(
    host,
    shown.map(c => c.def),
  );
  const body = found
    ? [
        h(
          'div',
          { key: 'n', 'data-find-count': found.length, style: { fontSize: 10, color: 'var(--muted)' } },
          tr('build.find.count', { n: String(found.length), s: String(shelves.length) }),
        ),
        found.length
          ? null
          : h('div', { key: 'none', 'data-find-none': '', style: { fontSize: 11, color: 'var(--muted)' } }, [
              tr('build.find.none'),
            ]),
      ]
    : [
        zoneTabs(host, zs, at.zone, fresh),
        chips(
          host,
          zs.find(z => z.zone === at.zone),
          at.shelf,
        ),
        at.zone === 'event' && fresh
          ? h('div', { key: 'new', style: { fontSize: 10, color: GOLD } }, tr('build.event.new'))
          : null,
      ];
  body.push(...sections(shelves, opts));
  const el = h(
    'div',
    { role: 'region', 'aria-label': lang, 'data-section': 'inventory', style: PANEL },
    findBox(host, text),
    ...body,
    notesOf(shown),
  );
  host.invEl = { gs, tab, shelf: shelfK, active, fresh, look: host.look, lang, text, q, el };
  return el;
}
// The zone and shelf open and the cells they show (the panel's foot counts their limits: web/edit-panel-frame.js)
function view(host) {
  const s = host.edit;
  if (!s) return { zone: null, shelf: null, cells: [] };
  const at = where(host, zonesOf(groups({ doc: s.draft, events: s.events })));
  return { zone: at.zone, shelf: at.shelf, cells: at.shelves.flatMap(x => x.items) };
}

// Whether the places show: the search's results hold one, or the Outdoor zone is open on all its shelves or on
// Places. Kept per (draft, events, text searched, zone, shelf, language: the names searched are its): every buildUi
// and the 250 ms tick ask (GĐ5 final M5).
let placed = { doc: null, events: null, q: null, tab: null, shelf: null, lang: null, out: false };
function onPlaces(host) {
  const s = host.edit;
  if (!s) return false;
  const q = queryOf(host),
    tab = host.buildTab,
    shelf = host.buildShelf,
    lang = tr('build.inventory'),
    m = placed;
  if (m.doc === s.draft && m.events === s.events && m.q === q && m.tab === tab && m.shelf === shelf && m.lang === lang)
    return m.out;
  const gs = groups({ doc: s.draft, events: s.events }),
    results = find(gs, q),
    out = results ? results.some(c => c.group === 'block') : view(host).cells.some(c => c.group === 'block');
  placed = { doc: s.draft, events: s.events, q, tab, shelf, lang, out };
  return out;
}

export const EditInventory = {
  ...{ groups, grid, panel, search, find, hits, norm, eventNew, onPlaces, view, noteOf },
  ...{ GROUPS, BUILD, CELL_W },
};
