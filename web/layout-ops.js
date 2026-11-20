// The editor's edits of a layout document's items (docs/specs/2026-11-20-island-builder-design.md §7.2): pure
// functions, each taking a document (web/layout-schema.js) and returning a new one that shares what it did not change;
// the document handed in is never touched, so an undo is the document from before (a snapshot). Fast: one pass over
// the items per edit. Pure: no office-scene, no React, no document; the server may import it.
//   addItem(doc, { d, x, y, f, c, on, slot })  { doc, id }: a new item, id 'i' + nextId (the next free one). A 'top'
//                     piece stands on hosts (on, slot: of the first host's surface slots), no x, y. An event's piece
//                     only on its fixed cell (LayoutDefault.eventItems) until it is movable: the frame draws it there.
//   moveItems(doc, ids, dx, dy)   doc: the items dx, dy cells along, the pieces on their tops with them. The first move
//                     drops nudge (today's offset off the grid) and keeps the shape: s = the cell it left, unless s
//                     is set. A top piece drops x, y and nudge and keeps on + slot (slot: its host's nearest slot
//                     when it had none); it moves only with all its hosts. holiday stays.
//   flipItems(doc, ids)           doc: f turned over where the definition flips (flip !== 'none'); else the same doc
//   removeItems(doc, ids)         doc: the items and every piece standing on one of them
//   duplicate(doc, ids, dx, dy)   { doc, ids }: copies dx, dy along (1, 1 unless given) with d, f, c and s (the
//                     source's anchor when it had none: the copy keeps the shape), never holiday, nudge or hide; the
//                     pieces on a copied host are copied onto the copy; ids are the selected items' copies, in order
//   setItem(doc, id, patch)       doc: patch sets f, c or s only (null drops c or s)
//   setCritters(doc, { dogs, bears, birds })  doc: the animals, each held to Catalog.ANIMALS; a field left out stays
//   reset(doc, 'default' | 'blank')  today's island without the event's pieces | an empty one of doc's size; nextId
//                     never goes down
//   OpError           what an edit refuses throws: { code, message }; CODES lists the codes and why
// Ids are never reused within a document: nextId only grows, and a new id skips any id the document already holds.
import { Catalog } from './catalog.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import { LayoutDefault } from './layout-default.js';
import { LayoutSchema } from './layout-schema.js';

const CODES = Object.freeze({
  'def.unknown': 'no catalogue definition has this d',
  'def.fixed': 'the definition is not movable (or not placeable) in this phase',
  mount: 'wall-mounted pieces and doors are edited with the walls (B7, phase 3)',
  'event.fixed': "an event's piece stands only on its fixed cell until it is movable",
  'item.unknown': 'the document has no item with this id',
  'top.host': 'a top piece needs hosts with a surface and a slot of it; nothing else stands on another item',
  'top.alone': 'a top piece moves or is copied only with its hosts',
  'top.split': 'a piece stands on two hosts, one moved and one not',
  range: `a cell outside ±${LayoutSchema.LIMITS.CELL}`,
  value: 'a value the document cannot hold',
  'patch.key': 'setItem sets f, c and s only',
  'reset.kind': "reset is 'default' or 'blank'",
});

class OpError extends Error {
  constructor(code, why) {
    super(`${code}: ${why || CODES[code]}`);
    this.name = 'OpError';
    this.code = code;
  }
}
const refuse = (code, why) => {
  throw new OpError(code, why);
};

const { CELL } = LayoutSchema.LIMITS;
const cellOk = v => Number.isInteger(v) && Math.abs(v) <= CELL;
const isDoor = d => typeof d === 'string' && d.startsWith('door.');

// The document's items by id (index into doc.items).
const index = doc => new Map(doc.items.map((it, i) => [it.id, i]));
function itemOf(doc, ix, id) {
  const i = ix.get(id);
  if (i === undefined) refuse('item.unknown', `no item ${id}`);
  return doc.items[i];
}

// The definition of d, if the editor may place (or remove) it at all: an event's piece passes (addItem checks its
// place); at, an item's edge: it hangs on a wall.
function placeDef(d, at) {
  if (isDoor(d) || at) refuse('mount', `${d} is a door or hangs on an edge`);
  const def = Catalog.get(d);
  if (!def) refuse('def.unknown', `no definition ${d}`);
  if (def.layer === 'mount') refuse('mount', `${d} hangs on a wall`);
  if (!Catalog.placeable(def) || (!def.movable && !def.event)) refuse('def.fixed', `${d} is not movable`);
  return def;
}
// An item the editor may move, flip, copy or restyle: placeable, movable, not an event's piece.
function editDef(it) {
  const def = placeDef(it.d, it.at);
  if (def.event) refuse('event.fixed', `${it.id} is ${it.d}`);
  return def;
}

// A colour choice for def: one index per axis at most, each on its axis.
function colours(def, c) {
  const ok =
    Array.isArray(c) &&
    c.length <= def.colors.length &&
    c.every((v, i) => Number.isInteger(v) && v >= 0 && v < def.colors[i].length);
  if (!ok) refuse('value', `c ${JSON.stringify(c)} is not a colour of ${def.id}`);
  return c.slice();
}
function flipOf(def, f) {
  if (f !== 0 && f !== 1) refuse('value', `f ${f} is not 0 or 1`);
  if (f && def.flip === 'none') refuse('value', `${def.id} does not flip`);
  return f;
}

// The id 'i' + n for the first n from nextId that no item or path holds; and the n after it.
function freshId(doc, taken, from) {
  let n = Number.isInteger(from) ? from : Number.isInteger(doc.nextId) ? doc.nextId : 1;
  while (taken.has('i' + n)) n++;
  taken.add('i' + n);
  return ['i' + n, n + 1];
}
const takenIds = doc => new Set([...doc.items.map(it => it.id), ...(doc.paths || []).map(p => p.id)]);

// The surface slot of host nearest a top piece's place today (x, y + nudge off the host's x, y + nudge).
function nearestSlot(it, host) {
  const sl = Catalog.get(host?.d)?.surface?.slots;
  if (!sl || !Number.isInteger(it.x) || !Number.isInteger(host.x)) return 0;
  const [nx, ny] = it.nudge || [0, 0],
    [hx, hy] = host.nudge || [0, 0];
  const rx = it.x + nx - host.x - hx,
    ry = it.y + ny - host.y - hy;
  let best = 0;
  sl.forEach(([sx, sy], i) => {
    const [ax, ay] = host.f ? [sy, sx] : [sx, sy];
    const [bx, by] = host.f ? [sl[best][1], sl[best][0]] : sl[best];
    if (Math.hypot(ax - rx, ay - ry) < Math.hypot(bx - rx, by - ry)) best = i;
  });
  return best;
}
// A top piece as it stands from the editor's first move on: on + slot, no x, y, nudge.
function onTop(it, doc, ix) {
  if (!('x' in it) && !('nudge' in it) && 'slot' in it) return it;
  const { x, y, nudge, ...rest } = it;
  return { ...rest, slot: it.slot ?? nearestSlot(it, doc.items[ix.get(it.on[0])]) };
}
// An item dx, dy along: nudge dropped, the shape kept (s), the rest as it was.
function shifted(it, dx, dy) {
  const [x, y] = [it.x + dx, it.y + dy];
  if (!cellOk(x) || !cellOk(y)) refuse('range', `${it.id} would stand at ${x},${y}`);
  const { nudge, ...rest } = it;
  return { ...rest, x, y, s: it.s || [it.x, it.y] };
}

// The selection with the top pieces standing on it: { group: Set of ids, tops: Set of the pieces carried }.
function carried(doc, ids, ix) {
  const group = new Set(ids);
  for (const id of ids) itemOf(doc, ix, id);
  const tops = new Set();
  for (const it of doc.items) {
    if (!Array.isArray(it.on) || !it.on.some(h => group.has(h))) continue;
    if (!it.on.every(h => group.has(h))) refuse('top.split', `${it.id} stands on ${it.on.join(', ')}`);
    tops.add(it.id);
  }
  for (const id of group) if (!tops.has(id) && doc.items[ix.get(id)].on) refuse('top.alone', `${id} without its host`);
  tops.forEach(id => group.add(id));
  return { group, tops };
}

function addItem(doc, { d, x, y, f = 0, c, on, slot } = {}) {
  const def = placeDef(d),
    ix = index(doc);
  const it = { id: null, d };
  if (def.layer === 'top') {
    const host = Array.isArray(on) && on.length ? on.map(h => doc.items[ix.get(h)]) : null;
    const slots = host?.[0] && Catalog.get(host[0].d)?.surface?.slots;
    const ok = host?.every(h => h && Catalog.get(h.d)?.surface && Catalog.get(h.d).layer !== 'top');
    if (!ok || !slots || !(Number.isInteger(slot) && slot >= 0 && slot < slots.length))
      refuse('top.host', `${d} on ${JSON.stringify(on)} slot ${slot}`);
    Object.assign(it, { on: on.slice(), slot });
  } else {
    if (on !== undefined || slot !== undefined) refuse('top.host', `${d} is not a top piece`);
    if (!Number.isInteger(x) || !Number.isInteger(y)) refuse('value', `${x},${y} is not a cell`);
    if (!cellOk(x) || !cellOk(y)) refuse('range', `${d} at ${x},${y}`);
    if (def.event) {
      const fixed = LayoutDefault.eventItems(def.event).find(e => e.d === d);
      if (!fixed || fixed.x !== x || fixed.y !== y || (fixed.f || 0) !== f)
        refuse('event.fixed', fixed ? `${d} stands at ${fixed.x},${fixed.y}` : `${d} has no fixed cell`);
    }
    Object.assign(it, { x, y });
  }
  if (flipOf(def, f)) it.f = 1;
  if (c !== undefined) it.c = colours(def, c);
  const [id, nextId] = freshId(doc, takenIds(doc));
  it.id = id;
  return { doc: { ...doc, items: [...doc.items, it], nextId }, id };
}

function moveItems(doc, ids, dx, dy) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) refuse('value', `${dx},${dy} is not a whole step`);
  const ix = index(doc);
  for (const id of ids) editDef(itemOf(doc, ix, id));
  if (!dx && !dy) return doc;
  const { group, tops } = carried(doc, ids, ix);
  const items = doc.items.map(it =>
    !group.has(it.id) ? it : tops.has(it.id) ? onTop(it, doc, ix) : shifted(it, dx, dy),
  );
  return { ...doc, items };
}

function flipItems(doc, ids) {
  const ix = index(doc),
    flip = new Set();
  for (const id of ids) if (editDef(itemOf(doc, ix, id)).flip !== 'none') flip.add(id);
  if (!flip.size) return doc;
  const items = doc.items.map(it => {
    if (!flip.has(it.id)) return it;
    const { f, ...rest } = it;
    return f ? rest : { ...rest, f: 1 };
  });
  return { ...doc, items };
}

function removeItems(doc, ids) {
  const ix = index(doc),
    gone = new Set(ids);
  for (const id of ids) placeDef(itemOf(doc, ix, id).d, doc.items[ix.get(id)].at);
  if (!gone.size) return doc;
  const items = doc.items.filter(it => !gone.has(it.id) && !(Array.isArray(it.on) && it.on.some(h => gone.has(h))));
  return { ...doc, items };
}

function duplicate(doc, ids, dx = 1, dy = 1) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) refuse('value', `${dx},${dy} is not a whole step`);
  const ix = index(doc);
  for (const id of ids) editDef(itemOf(doc, ix, id));
  const { group, tops } = carried(doc, ids, ix);
  const [taken, copyOf, out] = [takenIds(doc), new Map(), []];
  let next = doc.nextId;
  // the hosts first (in document order), so a top piece's copy can name its host's copy
  for (const pass of [false, true])
    for (const it of doc.items) {
      if (!group.has(it.id) || tops.has(it.id) !== pass) continue;
      const [id, n] = freshId(doc, taken, next);
      next = n;
      copyOf.set(it.id, id);
      const at = pass ? null : shifted(it, dx, dy);
      const cp = pass
        ? { id, d: it.d, on: it.on.map(h => copyOf.get(h)), slot: onTop(it, doc, ix).slot }
        : { id, d: it.d, x: at.x, y: at.y };
      if (it.f) cp.f = 1;
      if (it.c) cp.c = it.c.slice();
      if (!pass) cp.s = it.s ? it.s.slice() : [it.x, it.y];
      out.push(cp);
    }
  if (!out.length) return { doc, ids: [] };
  return { doc: { ...doc, items: [...doc.items, ...out], nextId: next }, ids: ids.map(id => copyOf.get(id)) };
}

function setItem(doc, id, patch = {}) {
  const ix = index(doc),
    it = itemOf(doc, ix, id),
    def = editDef(it);
  const bad = Object.keys(patch).filter(k => !['f', 'c', 's'].includes(k));
  if (bad.length) refuse('patch.key', `setItem cannot set ${bad.join(', ')}`);
  const next = { ...it };
  if (patch.f !== undefined) flipOf(def, patch.f) ? (next.f = 1) : delete next.f;
  if (patch.c === null) delete next.c;
  else if (patch.c !== undefined) next.c = colours(def, patch.c);
  if (patch.s === null) delete next.s;
  else if (patch.s !== undefined) {
    if (!(Array.isArray(patch.s) && patch.s.length === 2 && patch.s.every(cellOk)))
      refuse('value', `s ${JSON.stringify(patch.s)} is not a cell within ±${CELL}`);
    next.s = patch.s.slice();
  }
  const items = doc.items.slice();
  items[ix.get(id)] = next;
  return { ...doc, items };
}

function setCritters(doc, { dogs, bears, birds } = {}) {
  const was = doc.critters || { dogs: 0, bears: 0, birds: false };
  const count = (v, max, name) => {
    if (v === undefined) return was[name] ?? 0;
    if (typeof v !== 'number' || !Number.isFinite(v)) refuse('value', `${name} ${v} is not a count`);
    return Math.max(0, Math.min(max, Math.round(v)));
  };
  const A = Catalog.ANIMALS;
  const critters = {
    ...was,
    dogs: count(dogs, A.dog, 'dogs'),
    bears: count(bears, A.bear, 'bears'),
    birds: birds === undefined ? (was.birds ?? false) : A.bird > 0 && birds === true,
  };
  return { ...doc, critters };
}

// A third argument ({ events }) is taken and left: a user's default never holds an event's pieces (the plan's decision
// for "back to default"). The default is made once, as JSON (make() takes ~10 ms): every reset parses its own copy.
let defaultJson = null;
function reset(doc, kind) {
  let fresh;
  if (kind === 'default') fresh = JSON.parse((defaultJson ??= JSON.stringify(LayoutDefault.make({ events: [] }))));
  else if (kind === 'blank') fresh = LayoutDefault.blank(doc.size);
  else refuse('reset.kind', `no reset ${kind}`);
  const was = Number.isInteger(doc.nextId) ? doc.nextId : 1;
  return { ...fresh, nextId: Math.max(was, fresh.nextId) };
}

// prettier-ignore
export const LayoutOps = { addItem, moveItems, flipItems, removeItems, duplicate, setItem, setCritters, reset, OpError,
  CODES };
