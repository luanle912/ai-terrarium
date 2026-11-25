// The placement part of the /assets detail drawer, for an item with a catalogue definition (web/catalog-*.js): the
// footprint as a small isometric grid (2:1 diamonds, as the game draws its tiles), then the ground, what sits on it,
// the flip rule, the limit and what agents do there. An item with no definition of its own (a floor, a wall) is a
// region of the layout and gets a one-line note instead. Drawn as SVG so it takes the drawer's own colours.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames as N } from './catalog-names.js';
import { h } from './assets-ui-parts.js';

const CELL = 24; // px of a diamond's height; its width is twice that
const PAD = 6;
const NS = 'http://www.w3.org/2000/svg';

// The agent tiles of a definition: where a person stands to use it (spots, their wash basins, seats), as [x, y].
export function agentTiles(def) {
  const out = [];
  for (const s of def.spots || []) {
    out.push(s.tile);
    if (s.wash) out.push(s.wash.tile);
  }
  for (const s of def.seats || []) out.push(s.tile);
  return out;
}

// What the diagram shows: the footprint's cells and the agent tiles, with the box (in tiles) that holds them all, a
// tile in the ring round the footprint included.
export function diagram(def) {
  const fp = Catalog.footprint(def),
    dots = agentTiles(def),
    xs = [0, fp.w - 1, ...dots.map(t => t[0])],
    ys = [0, fp.h - 1, ...dots.map(t => t[1])];
  return { cells: fp.cells, dots, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

const key = (x, y) => x + ',' + y;
const poly = (cx, cy, w, hh) => `${cx},${cy - hh} ${cx + w},${cy} ${cx},${cy + hh} ${cx - w},${cy}`;

function Footprint({ def }) {
  const d = diagram(def),
    cols = d.x1 - d.x0 + 1,
    rows = d.y1 - d.y0 + 1,
    W = (cols + rows) * CELL + PAD * 2,
    H = (cols + rows) * (CELL / 2) + PAD * 2,
    // a tile's centre: x - y run along the width, x + y down the height
    at = (x, y) => [PAD + (rows + (x - d.x0) - (y - d.y0)) * CELL, PAD + (x - d.x0 + (y - d.y0) + 1) * (CELL / 2)],
    cell = new Map(d.cells.map(([x, y, ch]) => [key(x, y), ch])),
    dot = new Set(d.dots.map(t => key(t[0], t[1]))),
    tiles = [];
  for (let y = d.y0; y <= d.y1; y++)
    for (let x = d.x0; x <= d.x1; x++) {
      const ch = cell.get(key(x, y)),
        spot = dot.has(key(x, y));
      if (!ch && !spot) continue;
      const [cx, cy] = at(x, y);
      tiles.push(
        h('polygon', {
          key: 't' + key(x, y),
          points: poly(cx, cy, CELL, CELL / 2),
          className: 'as-fp-' + (ch === '#' ? 'solid' : ch === 's' ? 'clear' : 'ring'),
        }),
      );
      if (spot) tiles.push(h('circle', { key: 'd' + key(x, y), cx, cy, r: 4, className: 'as-fp-dot' }));
    }
  return h(
    'svg',
    {
      xmlns: NS,
      className: 'as-fp',
      width: W,
      height: H,
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': tr('assets.place.footprint'),
    },
    h(
      'defs',
      null,
      h(
        'pattern',
        { id: 'as-fp-hatch', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
        h('line', { x1: 0, y1: 0, x2: 0, y2: 4, className: 'as-fp-hatch' }),
      ),
    ),
    tiles,
  );
}

const Swatch = ({ kind, label }) =>
  h('span', { className: 'as-fp-key' }, h('i', { className: 'as-fp-sw as-fp-sw-' + kind }), label);

// "Fetch food ×2": each distinct act once, with how many spots of it there are
function actList(def) {
  const n = new Map();
  for (const s of def.spots || []) n.set(s.act, (n.get(s.act) || 0) + 1);
  const out = [...n].map(([a, c]) => N.act(a) + (c > 1 ? ' ×' + c : ''));
  if (def.seats && def.seats.length) out.push(tr('assets.place.seats', { n: def.seats.length }));
  return out;
}

function limitLines(def) {
  const S = Catalog.SIZE_LIMITS,
    k = def.limit,
    cap = Catalog.LIMITS[k],
    out = [tr('assets.place.limit.of', { name: N.limit(k), n: cap })];
  if (S.xs[k] !== cap || S.s[k] !== cap || S.l[k] !== cap)
    out.push(tr('assets.place.limit.sizes', { xs: S.xs[k], s: S.s[k], m: cap, l: S.l[k] }));
  if (k !== 'total') {
    out.push(tr('assets.place.limit.total', { n: Catalog.LIMITS.total }));
    out.push(tr('assets.place.limit.sizes', { xs: S.xs.total, s: S.s.total, m: S.m.total, l: S.l.total }));
  }
  if (def.maxBy) {
    const n = sz => Catalog.maxOf(def, sz);
    out.push(tr('assets.place.limit.item', { xs: n('xs'), s: n('s'), m: n('m'), l: n('l') }));
  }
  return out;
}

const Row = (label, children) => [h('dt', { key: 'l' }, label), h('dd', { key: 'd' }, children)];
const lines = list => list.map((l, i) => h('div', { key: i }, l));

// `e` is a registry entry: `def` names its definition, `region` ('floor' | 'wall') marks a part of the layout.
export function Placement({ e }) {
  const def = e.def && Catalog.get(e.def);
  if (!def && !e.region) return null;
  const head = h(
    'div',
    { key: 'h', className: 'as-sec' },
    tr('assets.place.title'),
    def && h('span', { className: 'as-sec-n' }, N.name(def.id)),
  );
  if (!def)
    return [
      head,
      h(
        'div',
        { key: 'r', className: 'as-muted' },
        e.region === 'wall' ? tr('assets.place.region.wall') : tr('assets.place.region.floor'),
      ),
    ];
  const acts = actList(def);
  return [
    head,
    h(
      'div',
      { key: 'f', className: 'as-fp-box' },
      h(Footprint, { def }),
      h(
        'div',
        { className: 'as-fp-legend' },
        h(Swatch, { kind: 'solid', label: tr('assets.place.legend.solid') }),
        h(Swatch, { kind: 'clear', label: tr('assets.place.legend.clear') }),
        h(Swatch, { kind: 'spot', label: tr('assets.place.legend.spot') }),
      ),
    ),
    h(
      'dl',
      { key: 'i', className: 'as-info' },
      Row(tr('assets.place.ground'), N.ground(def.ground)),
      Row(
        tr('assets.place.surface'),
        def.surface ? tr('assets.place.surface.yes', { n: def.surface.slots.length }) : tr('assets.place.surface.no'),
      ),
      Row(tr('assets.place.flip'), N.flip(def.flip)),
      Row(tr('assets.place.limit'), lines(limitLines(def))),
      Row(tr('assets.place.acts'), acts.length ? lines(acts) : tr('assets.place.acts.none')),
    ),
  ];
}
