// The builder's inventory (docs/specs/2026-11-20-island-builder-design.md §7, §10): what can be put on the island, by
// group, each piece with its picture, its name and how many the island holds over its max (Catalog.maxOf); a piece
// greyed, saying why, when a limit stops it (its group's, its own, the total) or its event is off. React elements
// through h(); the office's builder state (host.edit, web/office-build.js) is read, never kept here.
//   EditInventory.groups({ doc, events })  [{ id, items: [cell] }]: office, pantry, outdoor, block, and event while the
//                     event is on or the document holds one of its pieces; cell = { def, group, n, max, off, why,
//                     note }: n the document's items of it (hidden ones too, as limit.item counts), why the issue that
//                     greys it ({ code, args }: limit.<group>, limit.item, limit.total, event.hidden), note the line
//                     a place with people's or animals' life says (it works only where it is placed)
//                     Only movable, placeable pieces the editor puts down by themselves: no counter-top piece (Task
//                     16 places them on a counter) and no wall piece (phase 3). An event's pieces (the big tree, the
//                     church) are the event group's; they stand only on their own cell, so a click puts one there.
//   EditInventory.grid(group, { thumb, active, onPick })  the group's cells (thumb(def) a picture's URL or null)
//   EditInventory.panel(host)  the panel while building: the group tabs, the cells, the notes; the same element
//                     while nothing it shows changed (React then leaves it alone: no render per pointer move)
//   EditInventory.thumb(host, def, s)  def's picture (on its shape tile s when given), painted once by its own
//                     painter (ItemPaint through office-draw-paint.js, as the ghost and /assets draw it) into a small
//                     canvas, in the day's light, kept as a data URL per (def, s, look, device scale); null when the
//                     page has no painter for it (the church: its painter is the /assets page's, item-paint-scene.js,
//                     which the game does not load since its frame would then draw the scenery twice)
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames } from './catalog-names.js';
import { LayoutDefault } from './layout-default.js';
import { LayoutRules } from './layout-rules.js';
import { SceneLayout } from './scene-layout.js';
import { EditText } from './edit-text.js';
import { painted } from './office-draw-paint.js';
import { h, P, THEMES } from './office-scene.js';
import { officeG } from './office-util.js';

const GROUPS = ['office', 'pantry', 'outdoor', 'block', 'event'];
const GROUP_NAME = {
  office: () => tr('build.group.office'),
  pantry: () => tr('build.group.pantry'),
  outdoor: () => tr('build.group.outdoor'),
  block: () => tr('build.group.block'),
  event: () => tr('build.group.event'),
};
// The places whose life runs only where they are placed: no bench, nobody rests outside; no igloo, no bears...
const NOTE = {
  bench: () => tr('build.place.bench'),
  igloo: () => tr('build.place.igloo'),
  'block.smoking': () => tr('build.place.smoking'),
  'block.kennel': () => tr('build.place.kennel'),
};
const CELL_W = 72,
  THUMB_W = 64,
  THUMB_H = 44;

// The definitions the inventory offers, by group, in the catalogue's order (made once: the catalogue is fixed).
let byGroup = null;
function defs() {
  if (byGroup) return byGroup;
  byGroup = new Map(GROUPS.map(g => [g, []]));
  for (const d of Catalog.all()) {
    if (!Catalog.placeable(d) || !(d.movable || d.event) || d.layer === 'top' || d.layer === 'mount') continue;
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
        note: NOTE[def.id] ? NOTE[def.id]() : null,
      };
    });
    out.push({ id, items });
  }
  memo = { doc, events, out };
  return out;
}

// ---- the pictures ----
const THUMBS = new Map(); // def.id|s -> { look, k, url }
const NO_HOSTS = new Map();
function thumb(host, def, s = null) {
  if (!host || typeof document === 'undefined') return null;
  const k = Math.max(1, Math.min(3, Math.round((typeof window !== 'undefined' && window.devicePixelRatio) || 1))),
    look = host.look || null,
    key = s ? def.id + '|' + s[0] + ',' + s[1] : def.id,
    had = THUMBS.get(key);
  if (had && had.look === look && had.k === k) return had.url;
  let url = null;
  try {
    url = paintThumb(host, def, s, k);
  } catch (e) {
    url = null;
  }
  THUMBS.set(key, { look, k, url });
  return url;
}
// The art's box round its origin (the anchor cell's top corner), from the footprint and the height, scaled to fit.
function paintThumb(host, def, s, k) {
  const it = { id: '', d: def.id, x: 0, y: 0 };
  if (s) it.s = s;
  const p = painted({ it, def }, NO_HOSTS);
  if (!p) return null;
  const c = document.createElement('canvas');
  c.width = THUMB_W * k;
  c.height = THUMB_H * k;
  const ctx = c.getContext('2d'),
    { w, h: d } = Catalog.footprint(def, false),
    oh = (def.overhang || 0) * 16,
    x0 = -d * 16 - oh - 2,
    x1 = w * 16 + oh + 2,
    y0 = -Math.round((def.height || 12) * 1.2) - 6,
    y1 = (w + d) * 8 + 2,
    sc = Math.min(THUMB_W / (x1 - x0), THUMB_H / (y1 - y0), 2) * k,
    dx = (THUMB_W * k - (x1 - x0) * sc) / 2,
    dy = (THUMB_H * k - (y1 - y0) * sc) / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(sc, 0, 0, sc, dx - (x0 + p.ox) * sc, dy - (y0 + p.oy) * sc);
  const G = officeG(ctx, P, THEMES.day);
  G.t = 0;
  G.df = 1;
  G.look = host.look;
  G.cold = false;
  p.draw(G, host);
  return c.toDataURL();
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
      : // no painter on this page (the church: the landmark's sprites draw it): an empty frame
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

const PANEL = {
  position: 'absolute',
  zIndex: 100,
  top: 10,
  left: 10,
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
// A click: an event's piece straight onto its own cell; another piece taken up to place (again: put back).
function pick(host, c) {
  const def = c.def,
    s = host.edit;
  if (def.event) {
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
  if (m && m.gs === gs && m.tab === tab && m.active === active && m.look === host.look && m.lang === lang) return m.el;
  const g = gs.find(q => q.id === tab),
    notes = g.items.filter(c => c.note);
  const el = h(
    'div',
    { role: 'region', 'aria-label': lang, style: PANEL },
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
    grid(g, { thumb: def => thumb(host, def), active, onPick: c => pick(host, c) }),
    notes.length
      ? h(
          'ul',
          { style: { margin: 0, paddingLeft: 14, fontSize: 10, color: 'var(--muted)', maxWidth: 3 * CELL_W } },
          notes.map(c => h('li', { key: c.def.id }, CatalogNames.name(c.def.id) + ': ' + c.note)),
        )
      : null,
  );
  host.invEl = { gs, tab, active, look: host.look, lang, el };
  return el;
}

export const EditInventory = { groups, grid, panel, thumb, GROUPS, CELL_W };
