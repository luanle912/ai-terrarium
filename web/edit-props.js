// The builder's item panel (docs/specs/2026-11-20-island-builder-design.md §3.3, §7): what the selection can change.
// One item: its shape (the pieces that take their look from their tile: the shape tile s, as /assets finds one per
// look), its colours (one row per axis of def.colors, the first swatch today's), rotate counter-clockwise and
// clockwise (Shift+R's and R's; data-action rotateCcw, rotate: off, saying rotate.none, when the definition does not
// turn, Catalog.rotOf 1) with the way it faces (data-dir: SW / NW / NE / SE, or the two ends of the axis a 2-way piece
// with no front lies on), duplicate (Ctrl+D's, off for an event's piece; data-action dup), delete. Several: rotate,
// duplicate, delete. Nothing: the animals (0-3 dogs, 0-2 polar bears, the birds on or off; the bears at 0, and only 0
// to choose, while the island has no igloo, which the panel says). Every change is one command (EditState prop,
// rotate, dup, delete, critters). React elements through h(); the state is the office's (host.edit).
//   EditProps.model(state) -> { kind: 'none' } | { kind: 'many', n, rot: { off } }
//                     | { kind: 'one', it, def, fixed, rot: { off, r, dir, axis }, colours: [{ i, list, cur }],
//                         shapes: [{ i, s }], shape, lake? }   fixed: a piece not movable (none selectable today:
//                     every event's piece is movable, GĐ4b D15; no turn, no restyle); r its turn (Rot.of), dir the
//                     way it faces (Rot.facing; null with no front), axis [a, b] the ends of a 2-way piece's with no
//                     front (null otherwise; dir and axis null while off); cur the axis's colour index
//                     now (0: today's); shape the index of the shape shown (-1: none); lake { o: { ducks, fish,
//                     weed, lotus } } when the item is a lake (GĐ4b Q10: its four switches, each click one
//                     command: prop { id, patch: { o } })
//   EditProps.animals(state) -> { dogs, bears, birds, needIgloo, max: { dogs, bears } }: the draft's animals, and
//                     whether its build has no igloo (built.critters.why.bears 'need-igloo')
//   EditProps.panel(host, { thumb })  the panel, or null (nothing selected: the building or zone panel when there
//                     is one, web/edit-shell-panels.js, in its place); the same element while nothing it shows
//                     changed; its picture the item as it stands (its colours, its shape tile: web/edit-thumb.js)
//   EditProps.animalsPanel(host)  the animals' part alone (the builder's panel, web/edit-panel.js, folds it), the same
//                     element while the draft's animals and the language stay
//   EditProps.axisName(d, i, n) / colourName(d, i, j)  what axis i of d's colours paints, what its colour j is called
// With an item or several selected, the panel's top is "← Inventory" (data-action="back": the selection off and the
// inventory shown; Esc does the same; R9 Task 3), Delete and Duplicate at its foot.
// Both panels lie in the builder's panel (web/edit-panel.js), in its flow.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { CatalogNames } from './catalog-names.js';
import { EditThumb } from './edit-thumb.js';
import { EditShellPanels } from './edit-shell-panels.js';
import { EditShelves } from './edit-shelves.js';
import { EditInventory } from './edit-inventory.js';
import { LayoutRules } from './layout-rules.js';
import { hash } from './island-land.js';
import { h } from './office-scene.js';

// The looks a tile gives (the painters' own hashes, web/island-art.js and island-art-season.js; the same tiles as the
// /assets page's axes), and the first tile in 0..59 that gives each.
const LOOKS = {
  tree: [0, 1, 2].map(
    i => (x, y) =>
      Math.floor(hash(x, y, 190) * 3) === i &&
      hash(x, y, 180) > 0.5 === (i !== 1) &&
      hash(x, y, 160) > 0.5 === (i === 1),
  ),
  bush: ['big', 'small', 'big-berries', 'small-berries'].map(
    l => (x, y) => hash(x, y, 41) > 0.5 === l.startsWith('big') && hash(x, y, 43) > 0.6 === l.endsWith('berries'),
  ),
  mushroom: ['red-pair', 'red-one', 'brown-pair', 'brown-one'].map(
    l => (x, y) => hash(x, y, 45) > 0.4 === l.startsWith('red') && hash(x, y, 47) > 0.45 === l.endsWith('pair'),
  ),
  rock: [false, true].map(big => (x, y) => hash(x, y, 49) > 0.5 === big),
};
const TILES = new Map(); // def id -> [[x, y]] (found once)
function tilesOf(id) {
  if (!LOOKS[id]) return null;
  if (!TILES.has(id))
    TILES.set(
      id,
      LOOKS[id].map(ok => {
        for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (ok(x, y)) return [x, y];
        return [0, 0];
      }),
    );
  return TILES.get(id);
}

function model(s) {
  const sel = s.sel;
  if (!sel.length) return { kind: 'none' };
  const its = s.draft.items.filter(it => sel.includes(it.id));
  if (!its.length) return { kind: 'none' };
  if (its.length > 1)
    return {
      kind: 'many',
      n: its.length,
      rot: { off: !its.some(it => Catalog.canRotate(it.d)) },
    };
  const it = its[0],
    def = Catalog.get(it.d);
  if (!def) return { kind: 'none' };
  const fixed = !def.movable,
    tiles = fixed ? null : tilesOf(def.id),
    [tx, ty] = it.s || [it.x, it.y];
  return {
    kind: 'one',
    it,
    // (the default's winter-only igloo, until its first edit)
    winterOnly: it.wn === 1,
    def,
    fixed,
    rot: turnOf(it, def, fixed),
    colours: fixed ? [] : def.colors.map((list, i) => ({ i, list, cur: (it.c && it.c[i]) || 0 })),
    shapes: tiles ? tiles.map((t, i) => ({ i, s: t })) : [],
    shape: tiles ? LOOKS[def.id].findIndex(ok => ok(tx, ty)) : -1,
    ...(def.id.startsWith('scenery.lake.') ? { lake: { o: optionsOf(it) } } : null),
  };
}
// What the Rotate buttons and the way it faces say: off for a fixed piece or one that does not turn (rot 1); dir the
// way it faces, else (a 2-way piece with no front: a bench, a rug) the ends of the axis it lies on, its own x axis
// turned by r (as web/edit-overlay-dir.js draws it)
const LIES = Object.freeze([Object.freeze(['nw', 'se']), Object.freeze(['ne', 'sw'])]);
function turnOf(it, def, fixed) {
  const r = Rot.of(it, def),
    off = fixed || !Catalog.canRotate(def);
  if (off) return { off, r, dir: null, axis: null };
  return { off, r, dir: def.face0 ? Rot.facing(r, def.face0) : null, axis: def.face0 ? null : LIES[r & 1] };
}
const DIR = {
  sw: () => '↙ ' + tr('build.dir.sw'),
  nw: () => '↖ ' + tr('build.dir.nw'),
  ne: () => '↗ ' + tr('build.dir.ne'),
  se: () => '↘ ' + tr('build.dir.se'),
};
// The Rotate buttons (counter-clockwise, clockwise: one command each) and, for one piece that turns, the way it faces
function turnRow(host, m) {
  const off = m.rot.off,
    none = off && !m.fixed ? tr('build.rotate.none') : undefined,
    btn = (step, act, glyph, word, key) =>
      h(
        'button',
        {
          key: act,
          className: 'btn',
          'data-action': act,
          disabled: off,
          title: off ? none : word + ' (' + key + ')',
          'aria-label': word,
          onClick: () => host.buildDo({ type: 'rotate', step }),
          style: { padding: '3px 8px', fontSize: 11, opacity: off ? 0.5 : 1, cursor: off ? 'default' : 'pointer' },
        },
        glyph + ' ' + word,
      ),
    r = m.rot,
    dir = r.dir || (r.axis && r.axis.join('-'));
  return h(
    'div',
    { key: 'turn', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 } },
    btn(-1, 'rotateCcw', '↺', tr('build.rotateCcw'), 'Shift+R'),
    btn(1, 'rotate', '↻', tr('build.rotate'), 'R'),
    dir
      ? h(
          'span',
          { key: 'dir', 'data-dir': dir, style: { fontSize: 11 } },
          r.dir
            ? tr('build.dir') + ': ' + DIR[r.dir]()
            : tr('build.dir.axis') + ': ' + DIR[r.axis[0]]() + ' – ' + DIR[r.axis[1]](),
        )
      : null,
  );
}
// A lake's options (GĐ4b Q10): each on unless its item says false
const LAKE_O = ['ducks', 'fish', 'weed', 'lotus'];
function optionsOf(it) {
  const o = {};
  for (const k of LAKE_O) o[k] = !(it.o && it.o[k] === false);
  return o;
}
const LAKE_LABEL = {
  ducks: () => tr('build.lake.ducks'),
  fish: () => tr('build.lake.fish'),
  weed: () => tr('build.lake.weed'),
  lotus: () => tr('build.lake.lotus'),
};
// The lake's four switches, each click one command (prop on the lake: its o with that one turned over)
function lakeBody(host, m) {
  const o = m.lake.o;
  return [
    label(tr('build.lake.life')),
    h(
      'div',
      { key: 'lake', style: { display: 'flex', flexWrap: 'wrap', gap: '2px 10px' } },
      LAKE_O.map(k =>
        h(
          'label',
          {
            key: k,
            'data-lake-row': k,
            style: { display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 11 },
          },
          h('input', {
            type: 'checkbox',
            checked: o[k],
            'data-lake': k,
            onChange: () => host.buildDo({ type: 'prop', id: m.it.id, patch: { o: { ...o, [k]: !o[k] } } }),
          }),
          LAKE_LABEL[k](),
        ),
      ),
    ),
  ];
}

// What each colour axis paints and what its colours are called (def.colors, in order; the first today's): the desk's
// wood and chair, the pot, the sofa's fabric, the snowman's look. An axis this table does not know: "Colour n", its
// colours by number.
const PART = {
  wood: () => tr('build.axis.wood'),
  chair: () => tr('build.axis.chair'),
  pot: () => tr('build.axis.pot'),
  fabric: () => tr('build.axis.fabric'),
  look: () => tr('assets.axis.look'),
};
const COLOUR = {
  oak: () => tr('build.colour.oak'),
  birch: () => tr('build.colour.birch'),
  walnut: () => tr('build.colour.walnut'),
  blue: () => tr('build.colour.blue'),
  coral: () => tr('build.colour.coral'),
  green: () => tr('build.colour.green'),
  terracotta: () => tr('build.colour.terracotta'),
  white: () => tr('build.colour.white'),
  navy: () => tr('build.colour.navy'),
  teal: () => tr('build.colour.teal'),
  purple: () => tr('build.colour.purple'),
  rust: () => tr('build.colour.rust'),
  tall: () => tr('assets.snowman.tall'),
  stout: () => tr('assets.snowman.stout'),
  small: () => tr('assets.snowman.small'),
};
const AXES = {
  desk: [
    ['wood', ['oak', 'birch', 'walnut']],
    ['chair', ['blue', 'coral', 'green']],
  ],
  pot: [['pot', ['terracotta', 'white', 'navy']]],
  'pantry.sofa': [['fabric', ['teal', 'purple', 'rust']]],
  // (the snowman's colour is its look, by its scarf: R6)
  'event.snowman': [['look', ['tall', 'stout', 'small']]],
};
function axisName(d, i, n = 1) {
  const a = AXES[d] && AXES[d][i];
  if (a) return PART[a[0]]();
  return n > 1 ? tr('build.props.colorN', { n: String(i + 1) }) : tr('build.props.color');
}
function colourName(d, i, j) {
  const a = AXES[d] && AXES[d][i],
    k = a && a[1][j];
  return k ? COLOUR[k]() : tr('build.props.colorN', { n: String(j + 1) });
}

// The animals' panel (nothing selected): the draft's counts, held to Catalog.ANIMALS.
function animals(s) {
  const c = s.draft.critters || {},
    A = Catalog.ANIMALS,
    why = s.built && s.built.critters ? s.built.critters.why.bears : null;
  return {
    dogs: c.dogs || 0,
    bears: c.bears || 0,
    birds: !!c.birds,
    needIgloo: why === 'need-igloo',
    max: { dogs: A.dog, bears: A.bear },
  };
}

const label = text => h('div', { style: { fontSize: 10, color: 'var(--muted)', marginTop: 2 } }, text);
const small = (text, onClick, off = false, act = undefined, title = undefined) =>
  h(
    'button',
    {
      className: 'btn',
      'data-action': act,
      disabled: off,
      title,
      onClick,
      style: { padding: '3px 8px', fontSize: 11, opacity: off ? 0.5 : 1, cursor: off ? 'default' : 'pointer' },
    },
    text,
  );
// the colour choice with axis i at j (null: today's on every axis)
function colourPatch(m, i, j) {
  const c = m.colours.map(a => (a.i === i ? j : a.cur));
  return c.every(v => v === 0) ? null : c;
}

// A row of count buttons 0..max, the one now pressed; off(n): that one disabled.
function counts(kind, max, now, pick, off = () => false) {
  const out = [];
  for (let n = 0; n <= max; n++) {
    const on = n === now,
      no = off(n);
    out.push(
      h(
        'button',
        {
          key: n,
          className: 'btn' + (on ? ' btn-active' : ''),
          'data-critter': kind + ':' + n,
          'aria-pressed': on,
          disabled: no,
          onClick: () => pick(n),
          style: {
            minWidth: 26,
            padding: '3px 6px',
            fontSize: 11,
            opacity: no ? 0.4 : 1,
            cursor: no ? 'default' : 'pointer',
          },
        },
        String(n),
      ),
    );
  }
  return h('div', { key: kind, style: { display: 'flex', gap: 4 } }, out);
}
function animalsBody(host, a) {
  const set = patch => host.buildDo({ type: 'critters', patch });
  return [
    label(tr('build.critters.dogs')),
    counts('dogs', a.max.dogs, a.dogs, n => set({ dogs: n })),
    label(tr('build.critters.bears')),
    // with no igloo the island has none (0 shown) and only 0 may be chosen; the document keeps its count, so the
    // bears come back with an igloo
    counts(
      'bears',
      a.max.bears,
      a.needIgloo ? 0 : a.bears,
      n => set({ bears: n }),
      n => a.needIgloo && n > 0,
    ),
    a.needIgloo
      ? h(
          'div',
          { key: 'igloo', role: 'note', style: { fontSize: 10, color: '#ffd166' } },
          tr('build.critters.needIgloo'),
        )
      : null,
    h(
      'label',
      // (data-check-row: the whole row a finger's size on a touch screen, web/styles.css; R9 Task 5)
      {
        key: 'birds',
        'data-check-row': 'birds',
        style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, cursor: 'pointer' },
      },
      h('input', {
        type: 'checkbox',
        checked: a.birds,
        'data-critter': 'birds',
        onChange: () => set({ birds: !a.birds }),
      }),
      tr('build.critters.birds'),
    ),
  ];
}

// ---- what the piece is (docs/specs/2026-12-07-build-panel-ux-design.md §4) ----
const GROUND = {
  floor: () => tr('build.ground.floor'),
  grass: () => tr('build.ground.grass'),
  both: () => tr('build.ground.both'),
  water: () => tr('build.ground.water'),
  shore: () => tr('build.ground.shore'),
};
// where it stands: hung on a wall, on a top's slot, from a ceiling, else on its ground
function groundOf(def) {
  if (def.layer === 'mount') return tr('build.ground.wall');
  if (def.layer === 'top') return tr('build.ground.top');
  if (def.layer === 'ceiling') return tr('build.ground.ceiling');
  return GROUND[def.ground] ? GROUND[def.ground]() : '';
}
const SIZE_NAME = {
  xs: () => tr('build.size.xs'),
  s: () => tr('build.size.s'),
  m: () => tr('build.size.m'),
  l: () => tr('build.size.l'),
};
// [label, value] rows: its shelf and zone, its cells as it stands turned, where it stands, how many the island holds
// over its max for this size, and its limit group's count (desks, plants, lamps...) when it has one
function infoRows(doc, m) {
  const { def } = m,
    size = doc.size || 'm',
    { w, h: hh } = Catalog.footprint(def, (m.rot && m.rot.r) || 0),
    shelf = EditShelves.shelfOf(def),
    n = doc.items.filter(q => q.d === def.id).length,
    rows = [
      [
        'shelf',
        tr('build.info.shelf'),
        EditShelves.name(shelf) + ' · ' + EditShelves.zoneName(EditShelves.zoneOf(shelf)),
      ],
      ['size', tr('build.info.size'), tr('build.info.cells', { w: String(w), h: String(hh) })],
      ['ground', tr('build.info.ground'), groundOf(def)],
      [
        'count',
        tr('build.info.count'),
        tr('build.count', { n: String(n), max: String(Catalog.maxOf(def, size)) }) + ' · ' + SIZE_NAME[size](),
      ],
    ];
  if (def.limit && def.limit !== 'total') {
    const L = Catalog.limitsOf(size),
      c = LayoutRules.counts(doc)[def.limit] || 0;
    rows.push([
      'limit',
      '',
      tr('build.info.limit', { name: CatalogNames.limit(def.limit), n: String(c), max: String(L[def.limit]) }),
    ]);
  }
  return rows;
}
const INFO = { margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '3px 10px', fontSize: 10 };
function info(host, m) {
  const rows = infoRows(host.edit.draft, m),
    note = EditInventory.noteOf(m.def);
  return [
    h(
      'dl',
      { key: 'info', 'data-info': '', style: INFO },
      rows.flatMap(([k, label, value]) => [
        h('dt', { key: k + '-t', style: { color: 'var(--muted)' } }, label),
        h('dd', { key: k + '-d', 'data-info-row': k, style: { margin: 0 } }, value),
      ]),
    ),
    note ? h('div', { key: 'note', role: 'note', style: { fontSize: 10, color: '#ffd166' } }, note) : null,
  ];
}

// Duplicate (GĐ4a Q10: Ctrl+D without a keyboard): the selection's copies, as EditState dup places them
const DUP = Object.freeze({ type: 'dup' });
function body(host, m, thumb) {
  const act = a => () => host.buildDo(a);
  if (m.kind === 'many')
    return [
      h('strong', { key: 'n' }, tr('build.props.many', { n: String(m.n) })),
      turnRow(host, m),
      h(
        'div',
        { key: 'b', style: { display: 'flex', gap: 6 } },
        small(tr('build.duplicate'), act(DUP), false, 'dup'),
        small(tr('build.delete'), act({ type: 'delete' }), false, 'delete'),
      ),
    ];
  const { def, it } = m,
    // the item as it stands: its colours, and its shape (the tile it takes its look from, as the Style row says)
    url = thumb(def, LOOKS[def.id] ? it.s || [it.x, it.y] : it.s || null, it.c || null),
    out = [
      h(
        'div',
        { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 6 } },
        url ? h('img', { src: url, alt: '', width: 48, height: 33, style: { imageRendering: 'pixelated' } }) : null,
        h('strong', null, CatalogNames.name(def.id)),
      ),
      ...info(host, m),
    ];
  if (m.shapes.length)
    out.push(
      label(tr('build.props.style')),
      h(
        'div',
        { key: 's', style: { display: 'flex', flexWrap: 'wrap', gap: 3 } },
        m.shapes.map(o => {
          const pic = thumb(def, o.s),
            on = o.i === m.shape;
          return h(
            'button',
            {
              key: o.i,
              className: 'btn' + (on ? ' btn-active' : ''),
              'data-shape': o.i,
              'aria-pressed': on,
              title: tr('build.props.shape', { n: String(o.i + 1) }),
              onClick: act({ type: 'prop', patch: { s: o.s } }),
              style: { padding: 1, outline: on ? '2px solid #ffd166' : 'none' },
            },
            pic
              ? h('img', { src: pic, alt: '', width: 40, height: 28, style: { imageRendering: 'pixelated' } })
              : String(o.i + 1),
          );
        }),
      ),
    );
  if (m.lake) out.push(...lakeBody(host, m));
  // the igloo the default draws in winter only: out of winter it is not drawn (dashed in the builder), and says why
  if (m.winterOnly && !(host.look && host.look.extras && host.look.extras.has('igloo')))
    out.push(
      h('div', { key: 'wn', role: 'note', style: { fontSize: 10, color: '#ffd166' } }, tr('build.igloo.winter')),
    );
  for (const ax of m.colours)
    out.push(
      label(axisName(m.def.id, ax.i, m.colours.length)),
      h(
        'div',
        { key: 'c' + ax.i, style: { display: 'flex', gap: 4 } },
        ax.list.map((col, j) =>
          h('button', {
            key: j,
            'data-swatch': j,
            'aria-pressed': j === ax.cur,
            'aria-label': colourName(m.def.id, ax.i, j),
            title: colourName(m.def.id, ax.i, j) + (j === 0 ? ' · ' + tr('build.props.today') : ''),
            onClick: act({ type: 'prop', patch: { c: colourPatch(m, ax.i, j) } }),
            style: {
              width: 22,
              height: 22,
              padding: 0,
              cursor: 'pointer',
              background: col,
              border: j === ax.cur ? '2px solid #ffd166' : '2px solid var(--border)',
            },
          }),
        ),
      ),
    );
  out.push(
    // (greyed: a piece that does not turn says so, G8; a fixed one says nothing more)
    turnRow(host, m),
    h(
      'div',
      { key: 'b', style: { display: 'flex', gap: 6, marginTop: 4 } },
      small(tr('build.duplicate'), act(DUP), m.fixed, 'dup'),
      small(tr('build.delete'), act({ type: 'delete' }), false, 'delete'),
    ),
  );
  return out;
}

// (in the builder's panel's flow)
const PANEL = { display: 'flex', flexDirection: 'column', gap: 4 };
function panel(host, { thumb = (def, s, c) => EditThumb.of(host, def, s, c) } = {}) {
  const s = host.edit;
  if (!s) return null;
  const shell = EditShellPanels.panel(host, PANEL);
  if (shell) return shell;
  const lang = tr('build.props') + tr('build.critters') + tr('build.back'),
    c = host.propsEl;
  if (c && c.sel === s.sel && c.draft === s.draft && c.look === host.look && c.lang === lang) return c.el;
  const m = model(s),
    none = m.kind === 'none',
    name = none ? tr('build.critters') : tr('build.props');
  const el = h(
    'div',
    { role: 'region', 'aria-label': name, 'data-section': none ? 'animals' : 'item', style: PANEL },
    none
      ? h('div', { style: { fontSize: 10, color: '#ffd166' } }, name)
      : h(
          'button',
          {
            className: 'btn',
            'data-action': 'back',
            title: tr('build.back') + ' (Esc)',
            onClick: () => host.buildDo({ type: 'select', ids: [] }),
            style: { alignSelf: 'flex-start', padding: '3px 8px', fontSize: 11 },
          },
          tr('build.back'),
        ),
    ...(none ? animalsBody(host, animals(s)) : body(host, m, thumb)),
  );
  host.propsEl = { sel: s.sel, draft: s.draft, look: host.look, lang, el };
  return el;
}

function animalsPanel(host) {
  const s = host.edit;
  if (!s) return null;
  const a = animals(s),
    lang = tr('build.critters'),
    c = host.animalsEl;
  if (c && c.critters === s.draft.critters && c.need === a.needIgloo && c.lang === lang) return c.el;
  const el = h('div', { 'data-section': 'animals', style: PANEL }, ...animalsBody(host, a));
  host.animalsEl = { critters: s.draft.critters, need: a.needIgloo, lang, el };
  return el;
}

export const EditProps = { model, animals, panel, animalsPanel, axisName, colourName };
