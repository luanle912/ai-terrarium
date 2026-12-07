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
//   EditInventory.grid(group, { thumb, active, onPick })  the group's cells (thumb(def) a picture's URL or null)
//   EditInventory.panel(host)  the panel while building: the search box, the category column (vertical, the group
//                     tabs), the cells, the notes; the same element while nothing it shows changed (React then leaves
//                     it alone: no render per pointer move)
//   EditInventory.search(host, text, ime)  the search text kept in host.buildFind (in the panel's render key,
//                     redrawn); the text searched (host.buildFindQ) with it, except while an input method composes
//                     (ja, zh, ko, th: ime true, from compositionstart to compositionend, T2 review 5), when it stays
//   EditInventory.find(gs, text)  the cells of every group whose translated name holds text, without regard to case,
//                     marks (đ is d) or width (NFKD: half-width kana, full-width Latin, T2 review 4); text empty:
//                     null. While the box holds text the column's first entry is "Results" (selected, with the count)
//                     and the cells are those.
//   EditInventory.onPlaces(host)  whether it shows the places: its Places tab (block) is the one open, or the search's
//                     results hold a place (PO 01/12: the dock's marker, web/edit-overlay.js, shows then)
//   It lies in the builder's panel (web/edit-panel.js, R9 Task 2), the column beside three cells to a row.
// The pictures are web/edit-thumb.js's.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutRules } from './layout-rules.js';
import { SceneLayout } from './scene-layout.js';
import { EditText } from './edit-text.js';
import { EditThumb } from './edit-thumb.js';
import { EditKeys } from './edit-keys.js';
import { h } from './office-scene.js';

const GROUPS = ['office', 'pantry', 'outdoor', 'scenery', 'build', 'block', 'event'];
// the build group, in this order (taken out of their catalogue groups)
const BUILD = Object.freeze([
  ...['door.plain', 'door.glass', 'door.exit', 'wall.window-small', 'wall.window', 'wall.window-wide'],
  ...['clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'bookshelf.one', 'stairs', 'sign.zone'],
  ...['aircon', 'painting', 'wall-shelf', 'wall-tv', 'bar-shelf'],
  ...['kanban-board', 'acoustic-panel', 'neon-code', 'status-wall'],
  ...['chalkboard-menu', 'cafe-awning', 'wall-tapestry', 'window-curtains', 'wall-sconce'],
]);
// Kinds the catalogue keeps for the documents that hold one, no longer offered (GĐ5 FW5 R4: their art straddled their
// cells): the double planter (its three plants one to a cell instead: plant.fern, plant.grass, plant.tree), the
// two-cell bookshelf (bookshelf.one), the kitchen island (island-bar; the default's own stays where it stands)
const RETIRED = Object.freeze(['plants', 'bookshelf', 'pantry.island']);
const GROUP_NAME = {
  office: () => tr('build.group.office'),
  pantry: () => tr('build.group.pantry'),
  outdoor: () => tr('build.group.outdoor'),
  scenery: () => tr('build.group.scenery'),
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
  COLS = 3,
  CAT_W = 76,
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
function cell(c, { thumb: pic, active, onPick }) {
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
    h(
      'span',
      { style: { fontSize: 9, color: c.off ? '#ff8b8f' : 'var(--muted)' } },
      // (a season's piece out of its season says so on the card)
      c.why && c.why.code === 'when.hidden' ? tr('build.card.offseason') : count(c),
    ),
  );
}
function grid(group, opts) {
  return h(
    'div',
    { style: { display: 'grid', gridTemplateColumns: `repeat(${COLS}, ${CELL_W}px)`, gap: 4 } },
    group.items.map(c => cell(c, opts)),
  );
}

// (in the builder's panel's flow: the column and the cells beside it)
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
// ---- search (R9 Task 2) ----
// a name as it is searched: lower case, no marks (NFKD, the Latin combining marks dropped: the kana's voicing marks
// and the Thai vowels stay, the same on both sides), the widths folded, đ as d
const norm = t =>
  String(t || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd'); // (the d with a stroke)
// the cells whose translated name holds text, every group's, in the groups' order; null for no text
function find(gs, text) {
  const q = norm(text).trim();
  if (!q) return null;
  return gs.flatMap(g => g.items.filter(c => norm(CatalogNames.name(c.def.id)).includes(q)));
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
const FIND_BOX = { padding: '4px 6px', fontSize: 12, width: '100%', boxSizing: 'border-box' };
function findBox(host, find) {
  return h('input', {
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
  });
}
// A category's label (PO 01/12: "Lakes & mountains" broke inside "mountains"): its words whole, at 11 px when each
// fits the button's inside (CAT_W less its 6 px paddings and 2 px borders) at the panel's JetBrains Mono (0.6 em a
// letter, 1 em a CJK or Hangul one, the marks none), else one step down, 10 px. Korean keeps its words whole too
// (keep-all), the others break as the browser does (Thai by its dictionary, Chinese and Japanese between letters).
const CAT_IN = CAT_W - 16; // (76 less 12 of padding, 4 of border: 60)
const wordW = (w, size) => {
  let n = 0;
  for (const ch of w.normalize('NFC')) {
    const c = ch.codePointAt(0);
    n += c >= 0x2e80 ? size : c >= 0x300 && c <= 0x36f ? 0 : size * 0.6;
  }
  return n;
};
// (a Thai word, with no spaces, wraps where the browser's dictionary says: not measured here)
const catSize = label =>
  String(label)
    .split(/\s+/)
    .every(w => /[\u0e00-\u0e7f]/.test(w) || wordW(w, 11) <= CAT_IN + 1e-9)
    ? 11
    : 10;
const CAT_TEXT = { padding: '4px 6px', textAlign: 'left', overflowWrap: 'normal', width: '100%' };
const catBreak = label => (/[\uac00-\ud7a3]/.test(label) ? 'keep-all' : 'normal');
// the column's entries: the results while there is text, then the groups
function column(host, gs, tab, results, fresh) {
  const ids = (results ? ['@find'] : []).concat(gs.map(g => g.id)),
    sel = results ? '@find' : tab,
    go = id => {
      host.buildFind = host.buildFindQ = '';
      host.buildTab = id;
      host.buildUi(true);
    };
  const entry = (id, label) =>
    h(
      'button',
      {
        key: id,
        role: 'tab',
        'data-group': id,
        'aria-selected': id === sel,
        className: 'btn' + (id === sel ? ' btn-active' : ''),
        // (broken only at spaces, never inside a word: a word too wide at 11 px takes the label to 10; th, ja, zh
        // break as the browser does, by word; PO 01/12)
        style: { ...CAT_TEXT, fontSize: catSize(label), wordBreak: catBreak(label) },
        onClick: () => (id === '@find' ? null : go(id)),
        // Tab and Shift+Tab walk the categories (EditKeys.catStep); past the first or last the focus leaves
        onKeyDown: e => {
          const to = EditKeys.catStep(ids, id, e);
          if (!to) return;
          e.preventDefault();
          const row = e.currentTarget && e.currentTarget.parentNode,
            b = row && row.querySelector ? row.querySelector('[data-group="' + to + '"]') : null;
          if (to !== '@find') go(to);
          if (b && b.focus) b.focus(FOCUS);
        },
      },
      label,
    );
  return h(
    'div',
    {
      role: 'tablist',
      'aria-orientation': 'vertical',
      style: {
        width: CAT_W,
        flex: '0 0 ' + CAT_W + 'px',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        position: 'sticky',
        top: 0,
        alignSelf: 'flex-start',
      },
    },
    results ? entry('@find', tr('build.find.results') + ' ' + results.length) : null,
    gs.map(q => entry(q.id, GROUP_NAME[q.id]() + (q.id === 'event' && fresh ? ' •' : ''))),
  );
}
function panel(host) {
  const s = host.edit;
  if (!host.building || !s) return null;
  const events = s.events,
    gs = groups({ doc: s.draft, events }),
    tab = gs.some(g => g.id === host.buildTab) ? host.buildTab : gs[0].id,
    active = s.tool === 'place' && s.placing ? s.placing.d : null,
    fresh = eventNew(events),
    lang = tr('build.inventory'),
    text = host.buildFind || '',
    q = queryOf(host),
    m = host.invEl;
  if (m && m.gs === gs && m.tab === tab && m.active === active && m.fresh === fresh && m.look === host.look)
    if (m.lang === lang && m.text === text && m.q === q) return m.el;
  const results = find(gs, q),
    g = results ? { id: '@find', items: results } : gs.find(q => q.id === tab),
    // one line per note: the pieces sharing one (the counter-top ones) named together
    notes = [];
  for (const c of g.items) {
    if (!c.note) continue;
    const n = notes.find(q => q.note === c.note);
    if (n) n.names.push(CatalogNames.name(c.def.id));
    else notes.push({ note: c.note, names: [CatalogNames.name(c.def.id)] });
  }
  // the tab's pictures not painted yet: all in one go (D11)
  EditThumb.batch(
    host,
    g.items.map(c => c.def),
  );
  const el = h(
    'div',
    { role: 'region', 'aria-label': lang, 'data-section': 'inventory', style: PANEL },
    findBox(host, text),
    h(
      'div',
      { style: { display: 'flex', gap: 6, alignItems: 'flex-start' } },
      column(host, gs, tab, results, fresh),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 } },
        !results && tab === 'event' && fresh
          ? h('div', { style: { fontSize: 10, color: '#ffd166' } }, tr('build.event.new'))
          : null,
        results && !results.length
          ? h('div', { 'data-find-none': '', style: { fontSize: 11, color: 'var(--muted)' } }, tr('build.find.none'))
          : null,
        grid(g, { thumb: def => EditThumb.of(host, def), active, onPick: (c, e) => pick(host, c, e) }),
        notes.length
          ? h(
              'ul',
              { style: { margin: 0, paddingLeft: 14, fontSize: 10, color: 'var(--muted)' } },
              notes.map(c => h('li', { key: c.note }, c.names.join(', ') + ': ' + c.note)),
            )
          : null,
      ),
    ),
  );
  host.invEl = { gs, tab, active, fresh, look: host.look, lang, text, q, el };
  return el;
}

// (the tab as panel() resolves it: one the document no longer has falls back to the first). Kept per (draft, events,
// text searched, tab, language: the names searched are its): every buildUi and the 250 ms tick ask (GĐ5 final M5).
let placed = { doc: null, events: null, q: null, tab: null, lang: null, out: false };
function onPlaces(host) {
  const s = host.edit;
  if (!s) return false;
  const q = queryOf(host),
    tab = host.buildTab,
    lang = tr('build.inventory'),
    m = placed;
  if (m.doc === s.draft && m.events === s.events && m.q === q && m.tab === tab && m.lang === lang) return m.out;
  const gs = groups({ doc: s.draft, events: s.events }),
    results = find(gs, q),
    out = results
      ? results.some(c => c.group === 'block')
      : (gs.some(g => g.id === tab) ? tab : gs[0] && gs[0].id) === 'block';
  placed = { doc: s.draft, events: s.events, q, tab, lang, out };
  return out;
}

export const EditInventory = {
  ...{ groups, grid, panel, search, find, norm, eventNew, onPlaces },
  ...{ GROUPS, BUILD, CELL_W, COLS },
};
