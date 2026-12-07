// The editor's edits of a layout document's items (docs/specs/2026-11-20-island-builder-design.md §7.2): pure
// functions, each taking a document (web/layout-schema.js) and returning a new one that shares what it did not change;
// the document handed in is never touched, so an undo is the document from before (a snapshot). Fast: one pass over
// the items per edit. Pure: no office-scene, no React, no document; the server may import it.
//   addItem(doc, { d, x, y, f, c, on, slot, at, u })  { doc, id }: a new item, id 'i' + nextId (the next free one).
//                     A lake gets its shape tile s = [x, y] (M4). A door or a hung piece goes on edge at
//                     (LayoutOpsShell.addDoor, addMount; no at: value). A 'top'
//                     piece (the espresso machine, a desk lamp) stands in a slot of a host, never on a cell: on [host]
//                     an item whose definition has a surface (not itself on another), slot one of its slots no piece
//                     holds (left out: the first free one); no host -> top.host, no free slot -> top.full. LayoutBuild
//                     stands it there (on + slot, no x, y: web/layout-slots.js). An event's piece goes anywhere (every
//                     one is movable: Catalog.problems, GĐ4b D15).
//   riders(doc, id)               [ids]: what stands on the lake id and goes with it (GĐ4b Q6): the pavilions whose
//                     pillar is on its water, the falls on its water, and the fishing chairs whose +x cell (the side
//                     they face; +y flipped) is its water and which touch no other lake's water; [] for anything not
//                     a lake
//   moveItems(doc, ids, dx, dy)   doc: the items dx, dy cells along, the pieces on their tops with them, and what rides
//                     each lake among them (riders: one command, one undo; not themselves checked as movable). The
//                     first move drops nudge (today's offset off the grid) and keeps the shape: s = the cell it left,
//                     unless s is set; holiday stays. A top piece keeps its place on its host: one in a slot (on +
//                     slot) is left as it is (it stands where its host's slot goes); one of the default's (x, y +
//                     nudge) goes x, y along too, its nudge less the host's (on[0]) dropped one, whole cells carried
//                     into x, y; never slot or s. By cells it moves only with all its hosts (top.alone; alone: moveOn).
//   moveOn(doc, id, host, slot)   doc: the top piece id into a slot of host (another host, or another slot of its
//                     own): on [host] + slot, x, y and nudge dropped (the default's piece leaves today's place);
//                     slot left out: the first free one; top.host when host has no top, top.full when the slot is
//                     held (by another piece)
//   flipItems(doc, ids)           doc: f turned over where the definition flips (flip !== 'none'); else the same doc.
//                     The first flip drops nudge (GĐ5 Q15). The pieces on a flipped host's top flip with it (where
//                     their definition flips); one of the default's (x, y + nudge) goes into the free slot nearest it
//   turnOf(def, r) -> {} | { f: 1 } | { r }  how a turn r (clamped) is written: nothing at 0, f 1 for a 2-way kit
//                     piece, else r; addItem / addTop ({ r }), setItem ({ r }) and rotateItems all write it so
//   removeItems(doc, ids)         doc: the items, every piece standing on one of them and what rides each lake among
//                     them (riders); a door's opening becomes a plain wall again, joined to its neighbours of the
//                     same k, st, c (LayoutOpsShell.shutDoors)
//   duplicate(doc, ids, dx, dy)   { doc, ids }: copies dx, dy along (1, 1 unless given; a lake's copy alone, its
//                     riders not copied, Q6) with d, f, c, s, a and o (s set to the source's anchor when it had
//                     none, so the copy keeps the source's shape), never holiday, nudge or hide; the pieces on a
//                     copied host are copied onto the copy, at their place on it (as a move puts them); a top piece
//                     selected without its host is copied into a free slot of the same host (on[0]), top.full when it
//                     has none; ids are the selected items' copies, in order
//   setItem(doc, id, patch)       doc: patch sets f, c, s or o only (null drops c, s or o); o a lake's options
//                     { ducks, fish, weed, lotus } (GĐ4b Q10: each a boolean, one left out on; all on is written as
//                     no o), on a lake only. The first edit of a hidden item (the default's fishing chair) drops
//                     its hide: it is drawn from then on (Q8); a move does too, for the items moved (not what rides
//                     a moved lake)
//   setCritters(doc, { dogs, bears, birds })  doc: the animals, each held to Catalog.ANIMALS (birds a boolean); a
//                     field left out stays; nothing changed: doc itself
//   reset(doc, 'default' | 'blank', { base })  today's island (base: as Build opens on it now, its season's and
//                     event's pieces seeded, LayoutSeed.dflt; none: without them) | an empty one of doc's size
//                     (LayoutDefault.blank: since GĐ4b no lake, mountain, falls, pavilion or fishing chair either, Q11;
//                     it saves) with doc's animal switches (keptCritters); nextId never goes down
//   restore(doc, prev, { base })  the island before the last Done (prev { layout, savedAt }, GĐ5 Q12): prev.layout,
//                     the default's (reset 'default', with base) when null; nextId never goes down
//   resize(doc, 'm' | 's' | 'l')  an empty island of that size (as blank: nothing at all) with doc's animal switches
//                     (keptCritters); the same size: 'size.same'
//   keptCritters(doc, fresh)  the animals Clear all and a size change carry onto fresh: doc's dogs and birds, its
//                     bears only while fresh has an igloo
//   ...LayoutOpsShell the shell's edits (floors, paths, cover, walls, doors, hung pieces, zones):
//                     web/layout-ops-shell.js
//   OpError           what an edit refuses throws: { code, message }; CODES lists the codes and why (layout-op-base.js)
// Moving, flipping, copying or restyling an item on an edge (at) is refused (value): it moves along the walls.
// Ids are never reused within a document: nextId only grows, and a new id skips any id the document already holds.
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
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
import { LayoutOpBase } from './layout-op-base.js';
import { LayoutOpsShell } from './layout-ops-shell.js';
import { SceneryStamp } from './scenery-stamp.js';

const { OpError, CODES, refuse, cellOk, freshId, takenIds, overMax } = LayoutOpBase;

const { CELL } = LayoutSchema.LIMITS;
const isDoor = d => typeof d === 'string' && d.startsWith('door.');

// The document's items by id (index into doc.items).
const index = doc => new Map(doc.items.map((it, i) => [it.id, i]));
function itemOf(doc, ix, id) {
  const i = ix.get(id);
  if (i === undefined) refuse('item.unknown', `no item ${id}`);
  return doc.items[i];
}

// The definition of d, if the editor may place (or remove) it at all (an event's piece is movable as any other:
// Catalog.problems, GĐ4b D15). A hung piece or a door is put up on an edge (addItem with at:
// LayoutOpsShell.addMount, addDoor).
function placeDef(d) {
  const def = Catalog.get(d);
  if (!def) refuse('def.unknown', `no definition ${d}`);
  if (!Catalog.placeable(def) || !def.movable) refuse('def.fixed', `${d} is not movable`);
  return def;
}
// An item the editor may remove: movable (a door, a hung piece, a wall piece on a cell, an event's piece).
const removable = it => placeDef(it.d);
// An item the editor may move by cells, flip, copy or restyle: placeable, movable, on no edge (one on an edge moves
// along the walls: moveMount).
function editDef(it) {
  const def = placeDef(it.d);
  if (it.at) refuse('value', `${it.id} hangs on edge ${it.at}: it moves by moveMount`);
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
// (f only where the definition flips: a flip 'none' piece's f is one clean drops, LayoutSchema)
function flipOf(def, f) {
  if (f !== 0 && f !== 1) refuse('value', `f ${f} is not 0 or 1`);
  if (f && def.flip === 'none') refuse('value', `${def.id} does not flip`);
  return f;
}
function rotOf(def, r) {
  if (!Number.isInteger(r) || r < 0 || r > 3) refuse('value', `r ${r} is not 0, 1, 2 or 3`);
  if (r && !Catalog.canRotate(def)) refuse('value', `${def.id} does not rotate`);
  return Rot.clamp(r, def);
}
// How a turn r (0..3, clamped) of def is written on an item: nothing at 0; a 2-way kit piece (the stairs, the aisle,
// the floor's word: their painters read f) f: 1; any other r. The one rule of addItem, addTop, setItem, rotateItems
// (Catalog.turnOf, where LayoutSchema reads it too).
const turnOf = Catalog.turnOf;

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
function addTop(doc, def, { x, y, f, r, c, on, slot }) {
  if (x !== undefined || y !== undefined) refuse('top.host', `${def.id} stands in a slot, not on a cell`);
  if (!Array.isArray(on) || on.length !== 1) refuse('top.host', `${def.id} stands on one host`);
  const ix = index(doc),
    s = slotIn(doc, ix, on[0], hostOf(doc, ix, on[0]), slot);
  overMax(doc, [def.id]);
  const it = { id: null, d: def.id, on: [on[0]], slot: s };
  if (r !== undefined) Object.assign(it, turnOf(def, rotOf(def, r)));
  else if (flipOf(def, f)) it.f = 1;
  if (c !== undefined) it.c = colours(def, c);
  const [id, nextId] = freshId(doc, takenIds(doc));
  it.id = id;
  return { doc: { ...doc, items: [...doc.items, it], nextId }, id };
}

function addItem(doc, { d, x, y, f = 0, r, c, on, slot, at, u } = {}) {
  const def = placeDef(d);
  if (def.layer === 'mount' && LayoutOpsShell.isHung(def)) {
    if (at === undefined) refuse('value', `${d} hangs on an edge: at`);
    return isDoor(d) ? LayoutOpsShell.addDoor(doc, { d, at }) : LayoutOpsShell.addMount(doc, { d, at, u });
  }
  if (at !== undefined || u !== undefined) refuse('value', `${d} stands on a cell, not on an edge`);
  const it = { id: null, d };
  if (def.layer === 'top') return addTop(doc, def, { x, y, f, r, c, on, slot });
  if (on !== undefined || slot !== undefined) refuse('top.host', `${d} is not a top piece`);
  if (!Number.isInteger(x) || !Number.isInteger(y)) refuse('value', `${x},${y} is not a cell`);
  if (!cellOk(x) || !cellOk(y)) refuse('range', `${d} at ${x},${y}`);
  overMax(doc, [d]);
  Object.assign(it, { x, y });
  if (r !== undefined) Object.assign(it, turnOf(def, rotOf(def, r)));
  else if (flipOf(def, f)) it.f = 1;
  if (c !== undefined) it.c = colours(def, c);
  // a lake's shape tile where it is put (what lakeAt reads without one: the same picture), so its life stays its own
  // when it moves and LayoutShrink.seed never takes it for a GĐ4a lake (the GĐ4b fix wave, M4)
  if (lakeStamp(it)) it.s = [x, y];
  const [id, nextId] = freshId(doc, takenIds(doc));
  it.id = id;
  return { doc: { ...doc, items: [...doc.items, it], nextId }, id };
}

// ---- what rides a lake (GĐ4b Q6) ----
// A lake stamp's water as a Set of 'dx,dy' from its anchor, made once per stamp.
const WATERS = new WeakMap();
function waterOf(S) {
  let w = WATERS.get(S);
  if (!w) WATERS.set(S, (w = new Set(S.cells.map(([a, b]) => a + ',' + b))));
  return w;
}
const whole = it => Number.isInteger(it.x) && Number.isInteger(it.y);
const lakeStamp = it => {
  const S = whole(it) ? SceneryStamp.of(it.d) : null;
  return S && S.kind === 'lake' ? S : null;
};
const wet = (lake, S, x, y) => waterOf(S).has(x - lake.x + ',' + (y - lake.y));
const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
function riders(doc, id) {
  const lake = doc.items.find(it => it.id === id),
    S = lake ? lakeStamp(lake) : null;
  if (!S) return [];
  const others = [];
  for (const it of doc.items) {
    const T = it.id !== id && lakeStamp(it);
    if (T) others.push([it, T]);
  }
  const out = [];
  for (const it of doc.items) {
    if (it.id === id || !whole(it)) continue;
    if (it.d === 'pavilion' || it.d === 'scenery.falls') {
      if (wet(lake, S, it.x, it.y)) out.push(it.id);
    } else if (it.d === 'fishing-chair') {
      const [dx, dy] = Rot.frontVec(Rot.of(it, Catalog.get('fishing-chair')), 'se');
      if (wet(lake, S, it.x + dx, it.y + dy)) {
        const near = N4.some(([a, b]) => others.some(([o, T]) => wet(o, T, it.x + a, it.y + b)));
        if (!near) out.push(it.id);
      }
    }
  }
  return out;
}
// ids and what rides each lake among them, each once (in that order)
function withRiders(doc, ids) {
  const out = ids.slice(),
    had = new Set(ids);
  for (const id of ids) for (const r of riders(doc, id)) if (!had.has(r)) had.add(r), out.push(r);
  return out;
}

function moveItems(doc, ids, dx, dy) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) refuse('value', `${dx},${dy} is not a whole step`);
  const ix = index(doc);
  for (const id of ids) editDef(itemOf(doc, ix, id));
  if (!dx && !dy) return doc;
  const { group, tops } = carried(doc, withRiders(doc, ids), ix),
    own = new Set(ids);
  const items = doc.items.map(it =>
    !group.has(it.id)
      ? it
      : tops.has(it.id)
        ? onTop(it, doc, ix, dx, dy)
        : own.has(it.id)
          ? shown(shifted(it, dx, dy))
          : shifted(it, dx, dy),
  );
  return { ...doc, items };
}
// An item's first edit shows it (GĐ4b Q8: the default's hidden fishing chair, moved or restyled, is drawn from then
// on; GĐ5 Q17-B: the default's igloo, wn, is drawn all year from then on); one only riding a moved lake stays as it was
const shown = it => {
  if (!it.hide && !it.wn) return it;
  const { hide, wn, ...rest } = it;
  return rest;
};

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

// Rotate items by `step` (default +1 CW, -1 CCW) modulo def.rot. Drops nudge on first rotation, keeps `on` top
// pieces attached to their host's rotated slots (converting legacy x,y+nudge into on+slot) and rotates rotatable
// top pieces by `+step` too. Writes `r` (omitted when 0) and deletes legacy `f` on non-kit items; 2-dir kit items
// (stairs, floor.aisle, scenery.falls, etc.) keep `f: 1` for backward compatibility.
function rotateItems(doc, ids, step = 1) {
  if (!Number.isInteger(step) || step === 0) refuse('value', `step ${step} is not a non-zero integer`);
  const ix = index(doc),
    rot = new Set();
  for (const id of ids) if (Catalog.canRotate(editDef(itemOf(doc, ix, id)))) rot.add(id);
  if (!rot.size) return doc;
  const hosts = new Set(rot),
    slot = new Map();
  for (const it of doc.items) {
    if (!Array.isArray(it.on) || !hosts.has(it.on[0])) continue;
    const td = Catalog.get(it.d);
    if (td && Catalog.canRotate(td)) rot.add(it.id);
    if (Number.isInteger(it.slot) || !Number.isInteger(it.x)) continue;
    const h = doc.items[ix.get(it.on[0])],
      hd = Catalog.get(h.d),
      byId = id => doc.items[ix.get(id)],
      held = LayoutSlots.held(
        doc.items.filter(t => t.id !== it.id),
        h.id,
        byId,
      ),
      k = LayoutSlots.slotOf(it, h, hd);
    for (const [, v] of slot) if (v.on === h.id) held.add(v.slot);
    if (k >= 0 && !held.has(k)) slot.set(it.id, { on: h.id, slot: k });
  }
  const items = doc.items.map(it => {
    const to = slot.get(it.id),
      turn = rot.has(it.id);
    if (!turn && !to) return it;
    const def = Catalog.get(it.d),
      curR = Rot.of(it, def),
      nr = turn ? Rot.next(curR, def, step) : curR,
      { f, r, nudge, ...rest } = it;
    let out = rest;
    if (nr) out = { ...rest, ...turnOf(def, nr) };
    if (to) {
      const { x, y, s, ...clean } = out;
      out = { ...clean, on: [to.on], slot: to.slot };
    }
    return out;
  });
  return { ...doc, items };
}
const flipItems = (doc, ids) => rotateItems(doc, ids, 1);

function removeItems(doc, ids) {
  const ix = index(doc),
    gone = new Set(ids);
  const doors = [];
  for (const id of ids) {
    const it = itemOf(doc, ix, id);
    removable(it);
    if (isDoor(it.d) && it.at) doors.push(it.at);
  }
  for (const id of ids) for (const r of riders(doc, id)) gone.add(r);
  if (!gone.size) return doc;
  const items = doc.items.filter(it => !gone.has(it.id) && !(Array.isArray(it.on) && it.on.some(h => gone.has(h))));
  return { ...(doors.length ? LayoutOpsShell.shutDoors(doc, doors) : doc), items };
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
    out.push({
      id,
      d: it.d,
      on: [h],
      slot: s,
      ...(it.f ? { f: 1 } : {}),
      ...(it.r ? { r: it.r } : {}),
      ...(it.c ? { c: it.c.slice() } : {}),
    });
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
      if (it.r) cp.r = it.r;
      if (it.c) cp.c = it.c.slice();
      if (!pass) cp.s = it.s ? it.s.slice() : [it.x, it.y];
      // (a lake's art offset with its shape tile: the copy draws as the source does)
      if (!pass && it.a) cp.a = it.a.slice();
      // (a lake's switches, a floor mark's measure: the copy is the source's, GĐ5 FW5 B12)
      if (!pass && it.o) cp.o = { ...it.o };
      out.push(cp);
    }
  if (!out.length) return { doc, ids: [] };
  overMax(
    doc,
    out.map(cp => cp.d),
  );
  return { doc: { ...doc, items: [...doc.items, ...out], nextId: next }, ids: ids.map(id => copyOf.get(id)) };
}

// a lake's options (GĐ4b Q10): each true or false; one left out is on
const LAKE_O = ['ducks', 'fish', 'weed', 'lotus'];
function options(it, o) {
  if (!lakeStamp(it)) refuse('value', `${it.d} has no options`);
  const ok =
    o &&
    typeof o === 'object' &&
    !Array.isArray(o) &&
    Object.entries(o).every(([k, v]) => LAKE_O.includes(k) && typeof v === 'boolean');
  if (!ok) refuse('value', `o ${JSON.stringify(o)} is not a lake's options`);
  // (all on: no o, as the default writes none)
  const out = {};
  for (const k of LAKE_O) if (o[k] === false) out[k] = false;
  return Object.keys(out).length ? out : null;
}
const SET_KEYS = ['f', 'r', 'c', 's', 'o'];
function setItem(doc, id, patch = {}) {
  const ix = index(doc),
    it = itemOf(doc, ix, id),
    def = editDef(it);
  const bad = Object.keys(patch).filter(k => !SET_KEYS.includes(k));
  if (bad.length) refuse('patch.key', `setItem cannot set ${bad.join(', ')}`);
  let next = { ...it };
  if (patch.o !== undefined) {
    const o = patch.o === null ? null : options(it, patch.o);
    if (o) next.o = o;
    else delete next.o;
  }
  if (patch.r !== undefined) {
    const nr = rotOf(def, patch.r);
    delete next.f;
    delete next.r;
    Object.assign(next, turnOf(def, nr));
  } else if (patch.f !== undefined) {
    delete next.r;
    flipOf(def, patch.f) ? (next.f = 1) : delete next.f;
  }
  if (patch.c === null) delete next.c;
  else if (patch.c !== undefined) next.c = colours(def, patch.c);
  if (patch.s === null) delete next.s;
  else if (patch.s !== undefined) {
    if (!(Array.isArray(patch.s) && patch.s.length === 2 && patch.s.every(cellOk)))
      refuse('value', `s ${JSON.stringify(patch.s)} is not a cell within ±${CELL}`);
    next.s = patch.s.slice();
  }
  // a patch that changes nothing leaves the item as it was (its hide too: GĐ4b Task 10); a real change shows it (Q8)
  if (SET_KEYS.every(k => JSON.stringify(next[k]) === JSON.stringify(it[k]))) return doc;
  next = shown(next);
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

// base: the default Build opens on in the season and event now (web/layout-seed.js; GĐ5 final review I2: its snowmen,
// reindeer, big tree and church kept, as a fresh Build open gives), taken as it is (a copy of the caller's); none: the
// plain default, made once as JSON (make() takes ~10 ms), every reset parsing its own copy.
const defaultJson = {};
const plainDefault = sz =>
  JSON.parse((defaultJson[sz] ??= JSON.stringify(LayoutDefault.make({ size: sz, events: [] }))));
function reset(doc, kind, { base = null } = {}) {
  let fresh;
  if (kind === 'default' && base) fresh = base;
  else if (kind === 'default') fresh = plainDefault(LayoutSchema.SIZES.includes(doc.size) ? doc.size : 'm');
  else if (kind === 'blank') fresh = LayoutDefault.blank(doc.size);
  else refuse('reset.kind', `no reset ${kind}`);
  const was = Number.isInteger(doc.nextId) ? doc.nextId : 1;
  // (Clear all keeps the animals' switches as a size change does: keptCritters, GĐ5 FW5 B11)
  if (kind === 'blank') return { ...fresh, critters: keptCritters(doc, fresh), nextId: Math.max(was, fresh.nextId) };
  return { ...fresh, nextId: Math.max(was, fresh.nextId) };
}

// The animals' switches carried onto a fresh island by Clear all and a size change, one path for both (GĐ5 FW5 B11:
// Clear all used to set them all off, a size change to keep them all): the dogs and the birds as they were, the
// polar bears only while an igloo stands on the fresh island (they come only with one: the Animals panel), else off.
function keptCritters(doc, fresh) {
  const was = doc.critters || fresh.critters || { dogs: 0, bears: 0, birds: false },
    igloo = fresh.items.some(it => it.d === 'igloo');
  return { ...was, bears: igloo ? was.bears || 0 : 0 };
}

// The island before the last Done (GĐ5 Q12; prev { layout, savedAt } as GET /api/layout/prev answers, already brought
// up and cleaned): its document, the default's for layout null (as reset 'default'); nextId never down.
function restore(doc, prev, { base = null } = {}) {
  if (!prev || prev.layout === undefined) refuse('reset.kind', 'no previous island');
  // (no layout saved: the island was the hub's default, the Medium one, whatever size the draft has now)
  if (prev.layout === null) return reset(doc, 'default', { base: base || plainDefault('m') });
  const was = Number.isInteger(doc.nextId) ? doc.nextId : 1;
  return { ...prev.layout, nextId: Math.max(was, prev.layout.nextId || 1) };
}

// Another size (GĐ4a Q5): an empty island of that size, the animals' switches kept (they are no pieces), the zones gone
// (a blank island has none), nextId never down. The same size is refused (nothing to change).
function resize(doc, size) {
  if (!LayoutSchema.SIZES.includes(size)) refuse('reset.kind', `no size ${size}`);
  if (doc.size === size) refuse('size.same', `already ${size}`);
  const fresh = LayoutDefault.blank(size),
    was = Number.isInteger(doc.nextId) ? doc.nextId : 1;
  return { ...fresh, critters: keptCritters(doc, fresh), nextId: Math.max(was, fresh.nextId) };
}

// prettier-ignore
export const LayoutOps = { addItem, moveItems, moveOn, rotateItems, flipItems, turnOf, removeItems, duplicate,
  setItem, setCritters, reset, keptCritters, resize, restore, riders,
  ...LayoutOpsShell, OpError, CODES };
