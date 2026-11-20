// The editor's edits of a layout document's items (docs/specs/2026-11-20-island-builder-design.md §7.2): pure
// functions, each taking a document (web/layout-schema.js) and returning a new one that shares what it did not change;
// the document handed in is never touched, so an undo is the document from before (a snapshot). Fast: one pass over
// the items per edit. Pure: no office-scene, no React, no document; the server may import it.
//   addItem(doc, { d, x, y, f, c, on, slot })  { doc, id }: a new item, id 'i' + nextId (the next free one). A 'top'
//                     piece (the espresso machine, a desk lamp) stands in a slot of a host, never on a cell: on [host]
//                     an item whose definition has a surface (not itself on another), slot one of its slots no piece
//                     holds (left out: the first free one); no host -> top.host, no free slot -> top.full. LayoutBuild
//                     stands it there (on + slot, no x, y: web/layout-slots.js). An event's piece only on its fixed
//                     cell (LayoutDefault.eventItems) until it is movable: the frame draws it there.
//   moveItems(doc, ids, dx, dy)   doc: the items dx, dy cells along, the pieces on their tops with them. The first move
//                     drops nudge (today's offset off the grid) and keeps the shape: s = the cell it left, unless s
//                     is set; holiday stays. A top piece keeps its place on its host: one in a slot (on + slot) is
//                     left as it is (it stands where its host's slot goes); one of the default's (x, y + nudge) goes
//                     x, y along too, its nudge less the host's (on[0]) dropped one, whole cells carried into x, y;
//                     never slot or s. By cells it moves only with all its hosts (top.alone; alone: moveOn).
//   moveOn(doc, id, host, slot)   doc: the top piece id into a slot of host (another host, or another slot of its
//                     own): on [host] + slot, x, y and nudge dropped (the default's piece leaves today's place);
//                     slot left out: the first free one; top.host when host has no top, top.full when the slot is
//                     held (by another piece)
//   flipItems(doc, ids)           doc: f turned over where the definition flips (flip !== 'none'); else the same doc
//   removeItems(doc, ids)         doc: the items and every piece standing on one of them; a movable wall piece
//                     standing on a cell (pantry.wallcab, pantry.neon) may go, a door or a piece on an edge may not
//   duplicate(doc, ids, dx, dy)   { doc, ids }: copies dx, dy along (1, 1 unless given) with d, f, c and s (set to
//                     the source's anchor when it had none, so the copy keeps the source's shape), never holiday,
//                     nudge or hide; the pieces on a copied host are copied onto the copy, at their place on it (as a
//                     move puts them); a top piece selected without its host is copied into a free slot of the same
//                     host (on[0]), top.full when it has none; ids are the selected items' copies, in order
//   setItem(doc, id, patch)       doc: patch sets f, c or s only (null drops c or s)
//   setCritters(doc, { dogs, bears, birds })  doc: the animals, each held to Catalog.ANIMALS (birds a boolean); a
//                     field left out stays; nothing changed: doc itself
//   reset(doc, 'default' | 'blank')  today's island without the event's pieces | an empty one of doc's size; nextId
//                     never goes down
//   clear(doc)        doc: every item removeItems may remove gone (and the pieces on them); what stays is the
//                     land's fixed part (doors, pieces on edges, the restroom, the stairs, scenery, blockers), the
//                     floors, walls, paths, cover and animals: the builder's "clear all", a document Done can save in
//                     phase 2 (a blank one cannot: its office floors and scenery are the land's until phase 3/4)
//   OpError           what an edit refuses throws: { code, message }; CODES lists the codes and why
// Ids are never reused within a document: nextId only grows, and a new id skips any id the document already holds.
import { Catalog } from './catalog.js';
import './catalog-office.js';
import './catalog-pantry.js';
import './catalog-outdoor.js';
import './catalog-blocks.js';
import './catalog-scenery.js';
import './catalog-event.js';
import './catalog-build.js';
import { LayoutDefault } from './layout-default.js';
import { LayoutSchema } from './layout-schema.js';
import { LayoutSlots } from './layout-slots.js';

const CODES = Object.freeze({
  'def.unknown': 'no catalogue definition has this d',
  'def.fixed': 'the definition is not movable (or not placeable) in this phase',
  mount: 'wall-mounted pieces and doors are edited with the walls (B7, phase 3)',
  'event.fixed': "an event's piece stands only on its fixed cell until it is movable",
  'item.unknown': 'the document has no item with this id',
  'top.host': 'a top piece stands in a slot of a host with a surface, never on a cell; nothing else stands on another',
  'top.full': 'the host has no free slot for the piece (or the slot asked for is held)',
  'top.alone': 'a top piece moves by cells only with its hosts (alone it moves into a slot: moveOn)',
  'top.split': 'a piece stands on two hosts, one moved and one not',
  'top.place': 'a top piece in a slot (on + slot, no x, y) has no cell to move by: it moves with its host',
  range: `a cell outside ±${LayoutSchema.LIMITS.CELL}`,
  'limit.item': "more of this definition than its max (Catalog.maxOf; LayoutRules' limit.item)",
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
// An item the editor may remove: not a door, not on an edge, movable (a wall piece on a cell may go) or an event's.
function removable(it) {
  const def = Catalog.get(it.d);
  if (isDoor(it.d) || it.at) refuse('mount', `${it.id} is a door or hangs on an edge`);
  if (!def) refuse('def.unknown', `no definition ${it.d}`);
  if (!Catalog.placeable(def) || (!def.movable && !def.event)) refuse('def.fixed', `${it.d} is not movable`);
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

// A top piece dx, dy along with its host, keeping its place on it: the host (on[0]) drops its nudge, so the piece's
// nudge loses the host's; whole cells of it go into x, y (each |nudge| < 1). No slot, no s. A piece in a slot
// (on + slot, no x, y) stands where its host's slot goes: left as it is.
function onTop(it, doc, ix, dx, dy) {
  if (!Number.isInteger(it.x)) return it;
  const [hx, hy] = doc.items[ix.get(it.on[0])]?.nudge || [0, 0],
    [nx, ny] = it.nudge || [0, 0];
  const f = [nx - hx, ny - hy].map(v => Math.round(v * 1e6) / 1e6);
  const [x, y] = [it.x + dx + Math.trunc(f[0]), it.y + dy + Math.trunc(f[1])];
  if (!cellOk(x) || !cellOk(y)) refuse('range', `${it.id} would stand at ${x},${y}`);
  const { nudge, ...rest } = it,
    n = f.map(v => Math.round((v - Math.trunc(v)) * 1e6) / 1e6 + 0);
  return n[0] || n[1] ? { ...rest, x, y, nudge: n } : { ...rest, x, y };
}
// An item dx, dy along: nudge dropped, the shape kept (s), the rest as it was. One with no cell (a top piece in a
// slot that reached here without its host): top.place, never a cell 'NaN' out of range.
function shifted(it, dx, dy) {
  if (!Number.isInteger(it.x) || !Number.isInteger(it.y))
    refuse('slot' in it || it.on ? 'top.place' : 'value', `${it.id} stands in no cell`);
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

// Refuses (limit.item) when adding the definitions `ds` (one entry per new item) takes one past its max.
function overMax(doc, ds) {
  const n = new Map();
  for (const d of ds) n.set(d, (n.get(d) || 0) + 1);
  for (const it of doc.items) if (n.has(it.d)) n.set(it.d, n.get(it.d) + 1);
  for (const [d, k] of n)
    if (k > Catalog.maxOf(d)) refuse('limit.item', `${k} of ${d}, over its max ${Catalog.maxOf(d)}`);
}

// The host id h of a top piece: an item whose definition has a surface, standing on nothing itself.
function hostOf(doc, ix, h) {
  const host = typeof h === 'string' && ix.has(h) ? doc.items[ix.get(h)] : null,
    def = host && Catalog.get(host.d);
  if (!def || !def.surface || host.on || host.at) refuse('top.host', `${h} has no top to stand on`);
  return def;
}
// The slot of host h a piece goes into: `slot` (held by none but `self`), else the first free one; `also` the slots
// copies made in this edit took.
function slotIn(doc, ix, h, def, slot, self = null, also = null) {
  const byId = id => doc.items[ix.get(id)],
    held = LayoutSlots.held(
      doc.items.filter(t => t.id !== self),
      h,
      byId,
    );
  if (also) also.forEach(v => held.add(v));
  const n = def.surface.slots.length;
  if (slot === undefined || slot === null) {
    for (let i = 0; i < n; i++) if (!held.has(i)) return i;
    refuse('top.full', `${h} has no free slot`);
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= n) refuse('value', `slot ${slot} is not one of ${h}'s ${n}`);
  if (held.has(slot)) refuse('top.full', `slot ${slot} of ${h} is held`);
  return slot;
}
// A new top piece d (definition def) in a slot of host on[0].
function addTop(doc, def, { x, y, f, c, on, slot }) {
  if (x !== undefined || y !== undefined) refuse('top.host', `${def.id} stands in a slot, not on a cell`);
  if (!Array.isArray(on) || on.length !== 1) refuse('top.host', `${def.id} stands on one host`);
  const ix = index(doc),
    s = slotIn(doc, ix, on[0], hostOf(doc, ix, on[0]), slot);
  overMax(doc, [def.id]);
  const it = { id: null, d: def.id, on: [on[0]], slot: s };
  if (flipOf(def, f)) it.f = 1;
  if (c !== undefined) it.c = colours(def, c);
  const [id, nextId] = freshId(doc, takenIds(doc));
  it.id = id;
  return { doc: { ...doc, items: [...doc.items, it], nextId }, id };
}

function addItem(doc, { d, x, y, f = 0, c, on, slot } = {}) {
  const def = placeDef(d);
  const it = { id: null, d };
  if (def.layer === 'top') return addTop(doc, def, { x, y, f, c, on, slot });
  if (on !== undefined || slot !== undefined) refuse('top.host', `${d} is not a top piece`);
  if (!Number.isInteger(x) || !Number.isInteger(y)) refuse('value', `${x},${y} is not a cell`);
  if (!cellOk(x) || !cellOk(y)) refuse('range', `${d} at ${x},${y}`);
  if (def.event) {
    const fixed = LayoutDefault.eventItems(def.event).find(e => e.d === d);
    if (!fixed || fixed.x !== x || fixed.y !== y || (fixed.f || 0) !== f)
      refuse('event.fixed', fixed ? `${d} stands at ${fixed.x},${fixed.y}` : `${d} has no fixed cell`);
  }
  overMax(doc, [d]);
  Object.assign(it, { x, y });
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
    !group.has(it.id) ? it : tops.has(it.id) ? onTop(it, doc, ix, dx, dy) : shifted(it, dx, dy),
  );
  return { ...doc, items };
}

function moveOn(doc, id, on, slot) {
  const ix = index(doc),
    it = itemOf(doc, ix, id),
    def = editDef(it);
  if (def.layer !== 'top') refuse('top.host', `${id} is not a top piece`);
  const s = slotIn(doc, ix, on, hostOf(doc, ix, on), slot, id);
  if (!('x' in it) && it.on.length === 1 && it.on[0] === on && it.slot === s) return doc;
  const { x, y, nudge, s: shape, ...rest } = it;
  const items = doc.items.slice();
  items[ix.get(id)] = { ...rest, on: [on], slot: s };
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
  for (const id of ids) removable(itemOf(doc, ix, id));
  if (!gone.size) return doc;
  const items = doc.items.filter(it => !gone.has(it.id) && !(Array.isArray(it.on) && it.on.some(h => gone.has(h))));
  return { ...doc, items };
}

function duplicate(doc, ids, dx = 1, dy = 1) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) refuse('value', `${dx},${dy} is not a whole step`);
  const ix = index(doc),
    sel = new Set(ids);
  for (const id of ids) editDef(itemOf(doc, ix, id));
  // a top piece selected without any of its hosts: copied into a free slot of its first host
  const lone = new Set(
    ids.filter(id => {
      const on = doc.items[ix.get(id)].on;
      return Array.isArray(on) && on.every(h => !sel.has(h));
    }),
  );
  const { group, tops } = carried(
    doc,
    ids.filter(id => !lone.has(id)),
    ix,
  );
  const [taken, copyOf, out, took] = [takenIds(doc), new Map(), [], new Map()];
  let next = doc.nextId;
  for (const it of doc.items) {
    if (!lone.has(it.id)) continue;
    const h = it.on[0],
      also = took.get(h) || new Set(),
      s = slotIn(doc, ix, h, hostOf(doc, ix, h), undefined, null, also);
    took.set(h, also.add(s));
    const [id, n] = freshId(doc, taken, next);
    next = n;
    copyOf.set(it.id, id);
    out.push({ id, d: it.d, on: [h], slot: s, ...(it.f ? { f: 1 } : {}), ...(it.c ? { c: it.c.slice() } : {}) });
  }
  // the hosts first (in document order), so a top piece's copy can name its host's copy
  for (const pass of [false, true])
    for (const it of doc.items) {
      if (!group.has(it.id) || tops.has(it.id) !== pass) continue;
      const [id, n] = freshId(doc, taken, next);
      next = n;
      copyOf.set(it.id, id);
      const at = pass ? onTop(it, doc, ix, dx, dy) : shifted(it, dx, dy);
      // a piece in a slot is copied into the same slot of its host's copy
      const cp = 'x' in at ? { id, d: it.d, x: at.x, y: at.y } : { id, d: it.d };
      if (pass) Object.assign(cp, at.nudge ? { nudge: at.nudge } : {}, { on: it.on.map(h => copyOf.get(h)) });
      if (pass && 'slot' in it) cp.slot = it.slot;
      if (it.f) cp.f = 1;
      if (it.c) cp.c = it.c.slice();
      if (!pass) cp.s = it.s ? it.s.slice() : [it.x, it.y];
      out.push(cp);
    }
  if (!out.length) return { doc, ids: [] };
  overMax(
    doc,
    out.map(cp => cp.d),
  );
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
  const bool = v => (typeof v === 'boolean' ? v : refuse('value', `birds ${v} is not true or false`));
  const critters = {
    ...was,
    dogs: count(dogs, A.dog, 'dogs'),
    bears: count(bears, A.bear, 'bears'),
    birds: birds === undefined ? (was.birds ?? false) : A.bird > 0 && bool(birds),
  };
  // nothing changed: the same document (no command)
  if (doc.critters && ['dogs', 'bears', 'birds'].every(k => critters[k] === was[k])) return doc;
  return { ...doc, critters };
}

function clear(doc) {
  const ok = it => {
    try {
      removable(it);
      return true;
    } catch (e) {
      if (e instanceof OpError) return false;
      throw e;
    }
  };
  const gone = new Set(doc.items.filter(ok).map(it => it.id));
  if (!gone.size) return doc;
  const items = doc.items.filter(it => !gone.has(it.id) && !(Array.isArray(it.on) && it.on.some(h => gone.has(h))));
  return { ...doc, items };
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
export const LayoutOps = { addItem, moveItems, moveOn, flipItems, removeItems, duplicate, setItem, setCritters, reset,
  clear, OpError, CODES };
