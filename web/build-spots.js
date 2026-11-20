// What the items offer people (docs/specs/2026-11-20-island-builder-design.md §5.1): the blocks' own layouts, the
// seats at the desks, the idle spots and the table of device lights, worked out from a layout's items. Pure: no DOM,
// no canvas, no React; the server can load it.
//   BuildSpots.blocks(items, island, wall, issues)  { SMOKE, WC, DOG_HOUSES, igloo, rects, extra }: each block's logic
//                       (SmokeLogic.layout, RestroomLogic.layout, the kennels, the igloo) called with the rectangle of
//                       its item's anchor and its definition's size (spec 11)
//   BuildSpots.seats(items)          [{ key, item, tile, pt }]: the desks' seats
//   BuildSpots.spots(items, parts)   { spots: [{ key, ...IDLE_SPOTS' shape }], idle: IDLE_SPOTS }: the spots, in
//                                    today's order (RANK), the event's last; key is the item's id, '#' and the spot's
//                                    number on it; idle the same spot objects without it (the blocks' logic's own)
//   BuildSpots.props(items, extra)   { names, n, index(itemId, prop), light(itemId) }: PropUse's table
//                                    (web/prop-use.js) of what lights up while used
// An item's spot or seat stands where its definition puts it (web/catalog-item.js): its tile moved by the anchor, its
// pt by the anchor plus the nudge, rounded to 1e-9 so that today's written numbers come back exactly.
import { Catalog } from './catalog.js';
import './catalog-blocks.js';
import { SmokeLogic } from './smoke-logic.js';
import { RestroomLogic } from './restroom-logic.js';
import { LayoutDefault } from './layout-default.js';

const near = v => Math.round(v * 1e9) / 1e9;
const fl = Math.floor;

// The order today's IDLE_SPOTS (and PropUse.NAMES) list things in: the kitchen wall, the bar, the cafe tables, the
// arcades (their spots are LayoutDefault.FREE_SPOTS.arcade), the foosball, the lounge's free spots, the smoking
// corner, the restroom, the lake, the bench, the fishing spot. An agent holds a spot by its number (a.idleSpot), so
// this order keeps today's numbers. A definition not in it follows, in document order; the event's spots come last.
const RANK = [
  'pantry.fridge',
  'pantry.espresso',
  'pantry.grinder',
  'pantry.sink',
  'pantry.microwave',
  'pantry.drinkfridge',
  'pantry.island',
  'pantry.cafetable',
  'free:arcade',
  'pantry.arcade',
  'pantry.foosball',
  'free:lounge',
  'block.smoking',
  'block.restroom',
  'scenery.lake.l',
  'bench',
  'fishing-chair',
];
const rankOf = id => {
  const r = RANK.indexOf(id);
  return r < 0 ? RANK.length : r;
};
// Devices whose light is numbered per piece in document order (cafe0.., arcade0..).
const NUMBERED = new Set(['pantry.cafetable', 'pantry.arcade']);

// The rectangle an item takes: its anchor and its definition's size.
const rectOf = ({ it, def }, id) => ({ id, x: it.x, y: it.y, w: def.size[0], h: def.size[1] });
// The one rule for a block phase 1 builds once (the smoking corner, the restroom, the igloo): the first of its kind
// in document order is the block; any other is an issue and gives nothing (no ground, no spots, no lights): `extra`
// holds their ids, and spots() and props() leave them out.
function one(items, d, issues, extra) {
  const all = items.filter(p => p.def.id === d);
  for (const p of all.slice(1)) {
    issues.push({ code: 'block.extra', id: p.it.id, why: `phase 1 builds one ${d}` });
    extra.add(p.it.id);
  }
  return all[0];
}

function blocks(items, island, wall, issues) {
  const land = id => island.spots.find(s => s.id === id),
    extra = new Set();
  const at = (d, spot) => {
    const p = one(items, d, issues, extra);
    if (p) return rectOf(p, spot);
    issues.push({ code: 'block.missing', id: null, why: `no ${d}: the land's own place stands in` });
    return { ...land(spot) };
  };
  const smoke = at('block.smoking', 'east-front'),
    wc = at('block.restroom', 'east-back');
  const SMOKE = SmokeLogic.layout(smoke),
    WC = RestroomLogic.layout(wc, wall);
  // a kennel's x is the wall it stands against, y the middle of its cell; its dog comes and goes by the cell east of it
  const DOG_HOUSES = items
    .filter(p => p.def.id === 'block.kennel')
    .map(({ it }) => {
      const y = it.y + 0.5;
      return { x: it.x, y, door: [it.x + 1, it.y], front: [it.x + 1, y] };
    });
  const ig = one(items, 'igloo', issues, extra);
  if (!ig) issues.push({ code: 'block.missing', id: null, why: 'no igloo: the bears keep to the back lawn' });
  const igloo = ig ? [ig.it.x, ig.it.y] : [7, -10];
  const kennels = DOG_HOUSES.map(h => ({ x: h.x, y: fl(h.y), w: 1, h: 1 }));
  return { SMOKE, WC, DOG_HOUSES, igloo, rects: { smoke, wc, kennels }, extra };
}

// A definition's spot (or seat) on its item: tile by the anchor, pt by the art's origin; a numbered device's prop
// takes the piece's number; `host` is the definition's own note, left out.
function placed(s, it, n) {
  const [nx, ny] = it.nudge || [0, 0];
  const { host, ...o } = s;
  const out = {
    ...o,
    tile: [it.x + s.tile[0], it.y + s.tile[1]],
    pt: [near(it.x + nx + s.pt[0]), near(it.y + ny + s.pt[1])],
  };
  if (n >= 0 && s.prop) out.prop = s.prop + n;
  return out;
}
// Each item's number among the items of its definition, in document order.
function numbers(items) {
  const seen = Object.create(null);
  return items.map(p => (seen[p.def.id] = (seen[p.def.id] ?? -1) + 1));
}

function seats(items) {
  const out = [];
  for (const { it, def } of items)
    def.seats.forEach((s, i) => {
      const { tile, pt } = placed(s, it, -1);
      out.push({ key: it.id + '#' + i, item: it.id, tile, pt });
    });
  return out;
}

// parts: { blocks, island, eventIdle } of this build. What the build itself lays out gives its spots once, whatever the
// items say: the smoking corner's and the restroom's are their logic's (BuildSpots.blocks: the first block of its kind,
// or the land's place standing in), the lake's the land's bathing spots (scenery is part of the land in phase 1), the
// event's EventIdle's. Every other item gives its definition's spots; an extra block or an event's piece gives none.
function spots(items, { blocks: B, island, eventIdle }) {
  const num = numbers(items),
    groups = [];
  const keyed = (key, list) => list.map((s, i) => ({ key: key + '#' + i, s }));
  const first = d => items.find(p => p.def.id === d && !B.extra.has(p.it.id));
  const built = [
    ['block.smoking', B.SMOKE.spots],
    ['block.restroom', B.WC.spots],
    [
      'scenery.lake.l',
      island.pond.spots.map(s => ({ act: 'bath', tile: [s.x, s.y], pt: [s.x + 0.5, s.y + 0.5], front: true })),
    ],
  ];
  for (const [d, list] of built) groups.push({ rank: rankOf(d), list: keyed(first(d)?.it.id ?? d, list) });
  const own = new Set(built.map(([d]) => d));
  items.forEach((p, i) => {
    const { it, def } = p;
    if (def.event || own.has(def.id) || B.extra.has(it.id)) return;
    const made = def.spots.map(s => placed(s, it, NUMBERED.has(def.id) ? num[i] : -1));
    if (made.length) groups.push({ rank: rankOf(def.id), list: keyed(it.id, made) });
  });
  // (copied: nothing is shared between two builds)
  for (const [name, list] of Object.entries(LayoutDefault.FREE_SPOTS)) {
    const copy = list.map(f => ({ ...f, tile: [...f.tile], pt: [...f.pt] }));
    groups.push({ rank: rankOf('free:' + name), list: keyed('free.' + name, copy) });
  }
  groups.sort((a, b) => a.rank - b.rank);
  const all = [...groups.flatMap(g => g.list), ...keyed('event', eventIdle.spots)];
  return { spots: all.map(({ key, s }) => ({ key, ...s })), idle: all.map(e => e.s) };
}

// PropUse's table: the first 16 desks by their order, then each device's props in RANK order, then the desks past 16.
// A block built once lights its devices even when the land's place stands in for a missing item (its spots wash there).
function props(items, extra = new Set()) {
  const num = numbers(items),
    desks = [],
    devices = [];
  items.forEach((p, i) => {
    if (extra.has(p.it.id)) return;
    if (p.def.limit === 'desk') desks.push(p.it.id);
    else if (p.def.props.length) devices.push({ p, n: NUMBERED.has(p.def.id) ? num[i] : -1 });
  });
  for (const d of ['block.restroom'])
    if (!items.some(p => p.def.id === d)) devices.push({ p: { it: { id: d }, def: Catalog.get(d) }, n: -1 });
  devices.sort((a, b) => rankOf(a.p.def.id) - rankOf(b.p.def.id));
  const names = desks.slice(0, 16).map((_, i) => 'desk' + i),
    at = new Map();
  for (const { p, n } of devices)
    for (const prop of p.def.props) {
      const name = n >= 0 ? prop + n : prop;
      if (!names.includes(name)) names.push(name);
      at.set(p.it.id + '|' + prop, names.indexOf(name));
    }
  desks.forEach((id, i) => {
    if (i >= 16) names.push('desk' + i);
    at.set(id + '|monitor', i < 16 ? i : names.length - 1);
  });
  const index = (id, prop) => at.get(id + '|' + prop) ?? -1;
  // an item's light: its first prop's index, -1 for none
  const first = new Map(items.map(p => [p.it.id, p.def.props.length ? index(p.it.id, p.def.props[0]) : -1]));
  return { names, n: names.length, index, light: id => first.get(id) ?? -1 };
}

export const BuildSpots = { blocks, seats, spots, props, RANK };
