// What the items offer people (docs/specs/2026-11-20-island-builder-design.md §5.1): the blocks' own layouts, the
// seats at the desks, the idle spots and the table of device lights, worked out from a layout's items. Pure: no DOM,
// no canvas, no React; the server can load it.
//   BuildSpots.blocks(items, island, wall, issues, own, floors)  { SMOKE, WC, DOG_HOUSES, kennelIds, igloo, rects,
//                       extra }: each block's logic (SmokeLogic.layout, RestroomLogic.layout, the kennels, the igloo)
//                       called with the rectangle of its item's anchor and its definition's size (spec 11). A block
//                       with no item: in the default (own false) the land's place stands in (issue block.missing); in
//                       the user's own document (own) there is none: no smoking corner (SMOKE is NO_SMOKE: no pad,
//                       no spots, x null), no restroom (WC is RestroomLogic.NONE: no floor, no spots, none true; GĐ3
//                       Task 11, the restroom moves and goes like any block). No igloo item, in either: igloo null, no
//                       bears (web/polar-bears.js). The restroom's level (WC.lv) is the floor's it is set against
//                       (RestroomLogic.levelOf over the document's floor runs `floors`).
//                       kennelIds: each kennel's item id, in DOG_HOUSES' order
//   BuildSpots.NO_SMOKE  the smoking corner of an island without one
//   BuildSpots.seats(items)          [{ key, item, tile, pt }]: the desks' seats
//   BuildSpots.spots(items, parts)   { spots: [{ key, ...IDLE_SPOTS' shape }], idle: IDLE_SPOTS }: the spots, in
//                                    document order, the event's last; key is the item's id, '#' and the spot's
//                                    number on it; idle the same spot objects without it (the blocks' logic's own)
//   BuildSpots.props(items, extra)   { names, n, index(itemId, prop), light(itemId) }: PropUse's table
//                                    (web/prop-use.js) of what lights up while used
// An item's spot or seat stands where its definition puts it (web/catalog-item.js): its tile moved by the anchor, its
// pt by the anchor plus the nudge, rounded to 1e-9 so that today's written numbers come back exactly.
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import './catalog-blocks.js';
import { SmokeLogic } from './smoke-logic.js';
import { RestroomLogic } from './restroom-logic.js';
import { IslandScenery } from './island-scenery.js';

const near = v => Math.round(v * 1e9) / 1e9;
const fl = Math.floor;

// Devices whose light is numbered per piece in document order (cafe0.., arcade0..).
const NUMBERED = new Set(['pantry.cafetable', 'pantry.arcade']);
// The name of prop on the k-th piece (document order) of definition def: numbered devices prop + k; any other
// device's first piece the prop's own name (today's), each later copy one of its own (espresso.1, espresso.2, ...),
// so a copy lights up and is used apart from the first.
const propName = (def, k, prop) => (NUMBERED.has(def.id) ? prop + k : k > 0 ? prop + '.' + k : prop);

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

const NO_SMOKE = Object.freeze({
  x: null,
  y: null,
  paved: Object.freeze([]),
  entry: Object.freeze([]),
  shut: Object.freeze([]),
  blocked: Object.freeze([]),
  spots: Object.freeze([]),
});

// Each cell's floor level from the document's floor runs (a later run over an earlier one, as BuildShell fills them):
// 0 flat, 1 raised, -1 off every floor; read a few times per build (RestroomLogic.levelOf), so a scan of the runs.
const levelAt = floors => (x, y) => {
  let lv = -1;
  for (const f of floors || []) if (f.y === y && x >= f.x && x < f.x + f.n) lv = f.lv === 1 ? 1 : 0;
  return lv;
};

function blocks(items, island, wall, issues, own = false, floors = []) {
  const land = id => island.spots.find(s => s.id === id),
    extra = new Set();
  const at = (d, spot) => {
    const p = one(items, d, issues, extra);
    if (p) return rectOf(p, spot);
    if (own) return null;
    issues.push({ code: 'block.missing', id: null, why: `no ${d}: the land's own place stands in` });
    return { ...land(spot) };
  };
  const smoke = at('block.smoking', 'east-front'),
    wc = at('block.restroom', 'east-back');
  const SMOKE = smoke ? SmokeLogic.layout(smoke) : NO_SMOKE,
    WC = wc ? RestroomLogic.layout(wc, wall, RestroomLogic.levelOf(wc, levelAt(floors))) : RestroomLogic.NONE;
  // a kennel's x is the wall it stands against, y the middle of its cell; its dog comes and goes by the door cell
  const DOG_HOUSES = items
    .filter(p => p.def.id === 'block.kennel')
    .map(({ it, def }) => {
      const r = Rot.of(it, def),
        [dx, dy] = Rot.frontVec(r, 'se'),
        y = it.y + 0.5;
      if (!r) return { x: it.x, y, door: [it.x + 1, it.y], front: [it.x + 1, y] };
      return {
        x: it.x,
        y,
        r,
        dir: [dx, dy],
        door: [it.x + dx, it.y + dy],
        front: [it.x + 0.5 + dx * 0.5, y + dy * 0.5],
      };
    });
  // each kennel's item id, in DOG_HOUSES' order: a dog keeps its kennel by it across layouts (office-critters-sync.js)
  const kennelIds = items.filter(p => p.def.id === 'block.kennel').map(({ it }) => it.id);
  // the bears live only by an igloo item: none, no bears (no stand-in place, in the default either)
  const ig = one(items, 'igloo', issues, extra);
  if (!ig && !own) issues.push({ code: 'block.missing', id: null, why: 'no igloo: no bears' });
  const igloo = ig ? [ig.it.x, ig.it.y] : null;
  const kennels = DOG_HOUSES.map(h => ({ x: h.x, y: fl(h.y), w: 1, h: 1 }));
  return { SMOKE, WC, DOG_HOUSES, kennelIds, igloo, rects: { smoke, wc, kennels }, extra };
}

// A definition's spot (or seat) on its item: tile by the anchor, pt by the art's origin; its prop the piece's own
// (propName: def, the piece's number n among its definition's); `host` is the definition's own note, left out.
// A late spot's pts: its pt on the n-th piece (cycling), today's hand tuning (catalog-item.js); late and pts left out.
// A turned item's (Rot.of: its r, or a legacy f: 1 read as its turn) tile and pt turn round its anchor and art origin,
// as its footprint does (Catalog.footprint); a legacy f: 1 piece's are its r turn's, exactly. The piece is never drawn
// as its mirror image (spec §1), but the person at a spot may be (ruling C3 revised): their pose art reaches to the
// right, so one whose look the turn sends to the other side of the screen (Rot.crosses: e.g. a fridge's, NE at r 0,
// SW at r 2, NW at r 3) says mir, and is drawn mirrored round their own column (web/office-draw-walk.js walkActor),
// as the old flip drew every person at a flipped piece. The bench (2-way) turns as its r 0 art transposed (x <-> y,
// web/island-art.js: SE-facing at r 1), so its sitter's point is transposed too and they are mirrored, as before.
function placed(s, it, n, def = null) {
  const [nx, ny] = it.nudge || [0, 0];
  const { host, late, pts, ...o } = s;
  const p = pts && n >= 0 ? pts[n % pts.length] : s.pt,
    r = def ? Rot.of(it, def) : 0;
  let tx = s.tile[0],
    ty = s.tile[1],
    px = p[0],
    py = p[1];
  const bench = !!def && def.id === 'bench';
  if (r && bench) {
    [tx, ty, px, py] = [s.tile[1], s.tile[0], p[1], p[0]];
  } else if (r && def) {
    const [w, h] = def.size,
      [rtX, rtY] = Rot.pt(w, h, r, s.tile[0] + 0.5, s.tile[1] + 0.5);
    tx = fl(rtX);
    ty = fl(rtY);
    [px, py] = Rot.pt(w, h, r, p[0], p[1]);
  }
  const out = {
    ...o,
    tile: [it.x + tx, it.y + ty],
    pt: [near(it.x + nx + px), near(it.y + ny + py)],
  };
  if (r && bench) out.mir = true;
  else if (r && def && typeof s.front === 'boolean') {
    // (the person's look at r 0: the piece's facing when they are seen as it is, else the way it faces from)
    const base = def.face0 || 'sw',
      baseFront = !Rot.isBack(0, base),
      look = s.front === baseFront ? base : Rot.facing(2, base);
    out.front = !Rot.isBack(r, look);
    if (Rot.crosses(r, look)) out.mir = true;
  }
  if (def && def.id === 'fishing-chair' && (!it.hide || r)) {
    const [dx, dy] = Rot.frontVec(r, 'se');
    out.fishDir = [dx, dy];
  }
  if (n >= 0 && s.prop && def) out.prop = propName(def, n, s.prop);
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
      const { tile, pt } = placed(s, it, -1, def),
        r = Rot.of(it, def),
        rec = { key: it.id + '#' + i, item: it.id, tile, pt };
      if (r) rec.r = r;
      out.push(rec);
    });
  return out;
}

// A spot of a piece standing on hosts (it.on) whose stand point falls on a solid cell ('#') of a host: it stands on
// the cell it walks to instead (its tile; when that is a host's too, the cell in front of the host along its rotated
// front vector), in the cell's middle. The default's pieces stand in front of their counters: unchanged.
function clear(sp, it, hosts) {
  if (!hosts || !Array.isArray(it.on)) return sp;
  const solidAt = (x, y) => {
    for (const id of it.on) {
      const h = hosts.get(id);
      if (!h) continue;
      for (const c of Catalog.footprint(h.def, Rot.of(h.it, h.def)).cells)
        if (c[2] === '#' && h.it.x + c[0] === x && h.it.y + c[1] === y) return h;
    }
    return null;
  };
  if (!solidAt(fl(sp.pt[0]), fl(sp.pt[1]))) return sp;
  let [tx, ty] = sp.tile;
  const h = solidAt(tx, ty);
  if (h) {
    const hr = Rot.of(h.it, h.def),
      f = Catalog.footprint(h.def, hr),
      [dx, dy] = Rot.frontVec(hr, h.def.face0 || 'sw');
    tx = Math.max(h.it.x, Math.min(h.it.x + f.w - 1, tx));
    ty = Math.max(h.it.y, Math.min(h.it.y + f.h - 1, ty));
    if (dx > 0) tx = h.it.x + f.w;
    else if (dx < 0) tx = h.it.x - 1;
    if (dy > 0) ty = h.it.y + f.h;
    else if (dy < 0) ty = h.it.y - 1;
  }
  return { ...sp, tile: [tx, ty], pt: [tx + 0.5, ty + 0.5] };
}

// parts: { blocks, island, eventIdle, stand, off } of this build. What the build itself lays out gives its spots once,
// whatever the items say: the smoking corner's and the restroom's are their logic's (BuildSpots.blocks: the first
// block of its kind, or the land's place standing in), each lake's its bathing spots (ISLAND.lakes, keyed by its
// item), the event's EventIdle's. Every other item gives its definition's spots; an extra block or an event's piece
// gives none, nor a fishing chair that faces no lake's water (its +x cell; hidden or not: the default's).
// The order is the document's: each item's spots where the item is (a block's where its first item is; a block with
// no item, the land's place standing in, after the items, then a lake with no item), then the late spots (the
// arcades', the sofas': catalog-item.js late, GĐ5 Task 6, once LayoutDefault.FREE_SPOTS) by their late number, each in
// document order, only those on a cell stand(x, y) lets a person stand on (none dropped without stand), the event's
// last; none on a cell of `off` (keys, null for none: the big tree's trunk, walked through only, PO 01/12/2026).
// (Phase 1 kept today's order by a table, RANK; GĐ2 Task 5 let it go once: people hold a spot by its key,
// a.spotKey, so the numbers moving moves nobody.) A spot's key: its item's id, '#' and its number in the definition.
function spots(items, { blocks: B, island, eventIdle, stand = null, off = null }) {
  const num = numbers(items),
    all = [],
    late = [],
    hosts = items.some(p => p.it.on) ? new Map(items.map(p => [p.it.id, p])) : null;
  const keyed = (key, list) => list.forEach((s, i) => all.push({ key: key + '#' + i, s }));
  const built = new Map([
    ['block.smoking', B.SMOKE.spots],
    ['block.restroom', B.WC.spots],
  ]);
  // each lake's bathing spots (ISLAND.lakes), where its item is, keyed by the item: the lake of that id (the lakes are
  // built from their items, web/build-land.js); a lake with no item (an island's lists made otherwise) after the
  // blocks'
  const allLakes = IslandScenery.of(island).lakes,
    lakes = allLakes.slice(),
    baths = l => l.baths.map(s => ({ act: 'bath', tile: [s.x, s.y], pt: [s.x + 0.5, s.y + 0.5], front: true }));
  // a fishing chair is a place to fish only while it faces a lake's water (Rot.frontVec(r, 'se')): no lake, no fishing
  const wet = (it, def) => {
    const [dx, dy] = Rot.frontVec(Rot.of(it, def), 'se');
    const k = it.x + dx + ',' + (it.y + dy);
    for (let i = 0; i < allLakes.length; i++) if (allLakes[i].cells.has(k)) return true;
    return false;
  };
  const done = new Set();
  items.forEach((p, i) => {
    const { it, def } = p;
    if (def.event || B.extra.has(it.id) || done.has(def.id)) return;
    if (def.id.startsWith('scenery.lake.')) {
      const at = lakes.findIndex(l => l.id === it.id);
      if (at >= 0) keyed(it.id, baths(lakes.splice(at, 1)[0]));
    } else if (def.id === 'fishing-chair' && !wet(it, def)) {
      return;
    } else if (built.has(def.id)) {
      done.add(def.id);
      keyed(it.id, built.get(def.id));
    } else {
      // (a definition's late spots come after its others: the others keep their numbers)
      const own = [];
      def.spots.forEach((s, k) => {
        if (s.late) late.push({ late: s.late, at: late.length, key: it.id + '#' + k, s: placed(s, it, num[i], def) });
        else own.push(clear(placed(s, it, num[i], def), it, hosts));
      });
      keyed(it.id, own);
    }
  });
  for (const [d, list] of built) if (!done.has(d)) keyed(d, list);
  for (const l of lakes) keyed(l.id, baths(l));
  late.sort((a, b) => a.late - b.late || a.at - b.at);
  for (const l of late) if (!stand || stand(l.s.tile[0], l.s.tile[1])) all.push({ key: l.key, s: l.s });
  keyed('event', eventIdle.spots);
  const kept = off ? all.filter(({ s }) => !off.has(s.tile[0] + ',' + s.tile[1])) : all;
  return { spots: kept.map(({ key, s }) => ({ key, ...s })), idle: kept.map(e => e.s) };
}

// PropUse's table: the first 16 desks by their order, then each device's props in document order, then the desks past
// 16.
// A block built once lights its devices even when the land's place stands in for a missing item (its spots wash there).
function props(items, extra = new Set()) {
  const num = numbers(items),
    desks = [],
    devices = [];
  items.forEach((p, i) => {
    if (extra.has(p.it.id)) return;
    if (p.def.limit === 'desk') desks.push(p.it.id);
    else if (p.def.props.length) devices.push({ p, n: num[i] });
  });
  for (const d of ['block.restroom'])
    if (!items.some(p => p.def.id === d)) devices.push({ p: { it: { id: d }, def: Catalog.get(d) }, n: -1 });
  const names = desks.slice(0, 16).map((_, i) => 'desk' + i),
    at = new Map();
  for (const { p, n } of devices)
    for (const prop of p.def.props) {
      const name = n >= 0 ? propName(p.def, n, prop) : prop;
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

export const BuildSpots = { blocks, seats, spots, props, NO_SMOKE };
