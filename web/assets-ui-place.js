// The placement part of the /assets detail drawer, for an item with a catalogue definition (web/catalog-*.js): the
// footprint as a small isometric grid (2:1 diamonds, as the game draws its tiles) turned to the angle the drawer's
// selector (Turn) picked, then the ground, what sits on it, how many directions it turns to, the limit and what agents
// do there. An item with no definition of its own (a floor, a wall) is a region of the layout and gets a one-line note
// instead. Drawn as SVG so it takes the drawer's own colours.
// Turned r (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1), everything in the diagram is read off the same
// transforms the game uses: the cells and their '.' holes Catalog.footprint(def, r), the agent tiles as
// web/build-spots.js places them, the top slots as web/layout-slots.js does (Rot.pt) and the front arrow as the
// builder's overlay draws it (web/edit-overlay-dir.js: Rot.frontVec(r, def.face0), an axis for a 2-way piece with no
// front, none for one that does not turn), so it matches the turned canvas preview.
import { tr } from './i18n.js';
import { Catalog } from './catalog.js';
import { CatalogNames as N } from './catalog-names.js';
import { Rot } from './rot.js';
import { EditOverlayDir } from './edit-overlay-dir.js';
import { AssetsLogic } from './assets-logic.js';
import { Seg, h } from './assets-ui-parts.js';

const CELL = 24; // px of a diamond's height; its width is twice that
const PAD = 6;
const NS = 'http://www.w3.org/2000/svg';

// The agent tiles of a definition turned r: where a person stands to use it (spots, their wash basins, seats), as
// [x, y], each the cell its middle turns into round the anchor (Rot.pt, as web/build-spots.js places it).
export function agentTiles(def, r = 0) {
  const [w, hh] = def.size,
    out = [];
  const add = t => {
    if (!r) return out.push(t);
    const [x, y] = Rot.pt(w, hh, r, t[0] + 0.5, t[1] + 0.5);
    out.push([Math.floor(x), Math.floor(y)]);
  };
  for (const s of def.spots || []) {
    add(s.tile);
    if (s.wash) add(s.wash.tile);
  }
  for (const s of def.seats || []) add(s.tile);
  return out;
}

// Where a piece set on its top stands, per slot (def.surface.slots, from the art's origin, in tiles), turned r as
// web/layout-slots.js turns them.
export const slotPoints = (def, r = 0) =>
  def.surface ? def.surface.slots.map(([x, y]) => (r ? Rot.pt(def.size[0], def.size[1], r, x, y) : [x, y])) : [];

// The front arrow on the turned footprint, in tiles from the anchor, as web/edit-overlay-dir.js draws it on the
// builder's floor: from the middle out past the front edge (tail, tip), each head its two wings and its point; a
// double-headed axis (both) for a 2-way piece with no front; null for a piece with no way it faces.
const { OUT, HEAD, WING } = EditOverlayDir;
export function arrowOf(def, r = 0) {
  const k = EditOverlayDir.kind(def),
    v = k === 'axis' ? Rot.frontVec(r, 'se') : k ? Rot.frontVec(r, def.face0) : null;
  if (!v) return null;
  const [W, H] = Rot.size(def.size[0], def.size[1], r),
    [vx, vy] = v,
    both = k === 'axis',
    reach = (vx ? W / 2 : H / 2) + OUT,
    tip = [W / 2 + vx * reach, H / 2 + vy * reach],
    tail = both ? [W / 2 - vx * reach, H / 2 - vy * reach] : [W / 2, H / 2];
  const head = (t, s) => {
    const bx = t[0] - s * vx * HEAD,
      by = t[1] - s * vy * HEAD;
    return [[bx - vy * WING, by + vx * WING], t, [bx + vy * WING, by - vx * WING]];
  };
  return { both, tip, tail, heads: both ? [head(tip, 1), head(tail, -1)] : [head(tip, 1)] };
}

// What the diagram shows turned r: the footprint's cells, the agent tiles, the top slots and the front arrow, with the
// box (in tiles) that holds them all, a tile in the ring round the footprint included.
export function diagram(def, r = 0) {
  const fp = Catalog.footprint(def, r),
    dots = agentTiles(def, r),
    slots = slotPoints(def, r),
    arrow = arrowOf(def, r),
    ends = (arrow ? [arrow.tip, arrow.tail] : []).map(p => p.map(Math.floor)),
    xs = [0, fp.w - 1, ...dots.map(t => t[0]), ...ends.map(t => t[0])],
    ys = [0, fp.h - 1, ...dots.map(t => t[1]), ...ends.map(t => t[1])];
  return {
    cells: fp.cells,
    dots,
    slots,
    arrow,
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}

const key = (x, y) => x + ',' + y;
const poly = (cx, cy, w, hh) => `${cx},${cy - hh} ${cx + w},${cy} ${cx},${cy + hh} ${cx - w},${cy}`;

function Footprint({ def, r }) {
  const d = diagram(def, r),
    cols = d.x1 - d.x0 + 1,
    rows = d.y1 - d.y0 + 1,
    W = (cols + rows) * CELL + PAD * 2,
    H = (cols + rows) * (CELL / 2) + PAD * 2,
    // a point of the grid (in tiles): x - y run along the width, x + y down the height; a tile's centre its middle
    pt = (x, y) => [PAD + (rows + (x - d.x0) - (y - d.y0)) * CELL, PAD + (x - d.x0 + (y - d.y0)) * (CELL / 2)],
    at = (x, y) => pt(x + 0.5, y + 0.5),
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
  d.slots.forEach(([x, y], i) => {
    const [cx, cy] = pt(x, y);
    tiles.push(h('circle', { key: 's' + i, cx, cy, r: 2.5, className: 'as-fp-slot' }));
  });
  if (d.arrow) {
    const M = p => {
        const [x, y] = pt(p[0], p[1]);
        return `${x} ${y}`;
      },
      path = [
        'M' + M(d.arrow.tail) + 'L' + M(d.arrow.tip),
        ...d.arrow.heads.map(([a, b, c]) => `M${M(a)}L${M(b)}L${M(c)}`),
      ].join('');
    tiles.push(h('path', { key: 'ar', d: path, className: 'as-fp-arrow-rim' }));
    tiles.push(h('path', { key: 'a', d: path, className: 'as-fp-arrow' }));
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

// How many ways a piece turns: 4 or 2 directions, none (rot 1), or with its wall (a hung piece: its `at` side).
function turnsLine(def) {
  if (def.layer === 'mount' && !def.onCells) return tr('assets.place.turns.wall');
  const m = Catalog.rotOf(def);
  return m > 1 ? tr('assets.place.turns.n', { n: m }) : tr('build.rotate.none');
}

// The way a piece faces at each angle, in the builder's words (web/edit-props.js): its front, else (a 2-way piece
// with no front) the two ends of the axis it lies along, its own x axis turned by r.
const DIR = {
  sw: () => tr('build.dir.sw'),
  nw: () => tr('build.dir.nw'),
  ne: () => tr('build.dir.ne'),
  se: () => tr('build.dir.se'),
};
const LIES = [
  ['nw', 'se'],
  ['ne', 'sw'],
];
const facingWord = (def, r) =>
  def.face0
    ? DIR[Rot.facing(r, def.face0)]()
    : tr('build.dir.axis') + ': ' + DIR[LIES[r & 1][0]]() + ' – ' + DIR[LIES[r & 1][1]]();

// The drawer's angle selector for definition def (AssetsLogic.turns): 0°/90°/180°/270° for a rot 4 piece, 0°/90° for
// a rot 2 one, each titled with the way the piece faces there; a lone 0°, disabled, for one that does not turn (a hung
// one turns with its wall); nothing for an entry with no definition. value: the r shown; onChange(r).
export function Turn({ def, value, onChange }) {
  const rs = AssetsLogic.turns(def),
    one = rs.length === 1;
  if (!rs.length) return null;
  return h(Seg, {
    label: tr('assets.detail.turn'),
    value: one ? 0 : value,
    options: rs.map(r => ({
      id: r,
      label: r * 90 + '°',
      disabled: one,
      title: one ? tr('build.rotate.none') : facingWord(def, r),
    })),
    onChange,
  });
}

// `e` is a registry entry: `def` names its definition, `region` ('floor' | 'wall') marks a part of the layout. r: the
// angle the drawer's selector shows it at (0..3; 0 for a piece that does not turn).
export function Placement({ e, r = 0 }) {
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
  const acts = actList(def),
    turn = Rot.clamp(r, def),
    arrow = arrowOf(def, turn);
  return [
    head,
    h(
      'div',
      { key: 'f', className: 'as-fp-box' },
      h(Footprint, { def, r: turn }),
      h(
        'div',
        { className: 'as-fp-legend' },
        h(Swatch, { kind: 'solid', label: tr('assets.place.legend.solid') }),
        h(Swatch, { kind: 'clear', label: tr('assets.place.legend.clear') }),
        h(Swatch, { kind: 'spot', label: tr('assets.place.legend.spot') }),
        def.surface && h(Swatch, { kind: 'slot', label: tr('assets.place.legend.slot') }),
        arrow &&
          (arrow.both
            ? h(Swatch, { kind: 'axis', label: tr('build.dir.axis') })
            : h(Swatch, { kind: 'front', label: tr('assets.place.legend.front') })),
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
      Row(tr('assets.place.turns'), turnsLine(def)),
      Row(tr('assets.place.limit'), lines(limitLines(def))),
      Row(tr('assets.place.acts'), acts.length ? lines(acts) : tr('assets.place.acts.none')),
    ),
  ];
}
