// The builder's state and its reducer (docs/specs/2026-11-20-island-builder-design.md §7.1, 7.2; the state machine of
// docs/history.md#gd2, Task 12). Pure: no office-scene, no React, no DOM.
//   EditState.init({ base, baseRev, draft, events, rebuild, fits }) -> State: draft the saved draft (null: the base);
//                     rebuild(doc, prev) -> { built, issues } is handed in (the page: LayoutBuild.build(doc, { events,
//                     own, prev: prev.built }) and LayoutRules.check(doc, built, { before }); a test: a fake), prev the
//                     state before (null at init); fits the ghost's check (LayoutRules.fits unless given)
//   EditState.reduce(state, action) -> State: a new state, or the same one when nothing changed; it never throws on
//                     what the user did: a refused edit (an OpError, a rule of class reject) is `status`
// State = { base, baseRev, draft, built, issues, past: [{ draft, sel }], future, sel: string[], tool: 'select' |
//   'place' | 'floor' | 'path' | 'cover' | 'wall' | 'zone', placing: { d, r, c, to, at, ok, why } | null, hover:
//   { tile, id, lock } | null, drag: null | { kind: 'move' | 'box' | 'rect' | 'line', from, to, ids, ok, why, top?,
//   d?, at?, erase?, rides? }, confirm: null | 'default' | 'blank' | 'size' | 'preset' | 'prev' | 'cancel',
//   confirmSize, confirmStart (a size change's start: a template of LayoutPresets.LIST or 'blank'), confirmPreset
//   (the template asked), prev: { layout, savedAt } | null |
//   undefined (the island before the last Done, GĐ5 Q12: undefined not loaded yet, null none), view: { grid, light,
//   hideWalls, multi? }, dirty,
//   status: null | { code, why?, issue?, ds? }, closed: null | 'cancel', brush, zonePick, edge, events, rebuild,
//   fits, kcur, kcurOff }
//   The shell's tools (tool floor .. zone, brush, zonePick, drag rect and line, a hung piece placed or dragged along
//   the walls: placing.at, drag.at an edge) are web/edit-tools.js's: reduce hands it every action first.
//   tile { x, y, z } (EditPick.screenToTile); why the first issue of class reject fits gave (null: ok); a box drag's
//   ids the selection it adds to (Shift), else []; a move drag's rides what stands on a lake of ids and goes with it
//   (LayoutOps.riders, worked out at the press: its ghost, its overlaps left out, its old cells free for the flood;
//   each, but a hidden one, held where it lands too, and in the one flood: B-13);
//   at a slot (EditPick.pickSlot's record { host, slot, ... }) where
//   a counter-top piece (layer 'top') goes: the one being placed, or the one being dragged (drag.top, its d)
// Actions ({ type, ... }):
//   move { tile, id, lock, slot }  the pointer: hover; while dragging an item `to` and ok/why by fits (no build); in
//                       place, the ghost's cell and ok/why; a box's corner. id EditPick.pickItem's, lock pickAny's when
//                       id is null (a fixed item under the pointer: the "can't move" hint); slot EditPick.pickSlot's
//                       (the page asks it only while a top piece is placed or dragged): no slot, fit.surface
//   down { tile, id, shift, key }  select: on an item a move drag (sel that item, kept when it is in sel already; Shift
//                       (Cmd, Ctrl on the page) toggles it, no drag), on empty ground a box drag; a top piece alone
//                       is dragged from slot to slot (drag.top); place: the ghost added where ok (command; a top
//                       piece into its slot)
//   up { shift }        a move: moveItems by to - from when ok and not 0 (command), else back; a top piece: moveOn
//                       into the slot under it (command), off every surface refused (status top.host); a box: sel =
//                       the movable items anchored in it (Shift: added to sel)
//   pick { d, c }       place d (r 0); rotate { step }: R (step 1, clockwise) or Shift+R (-1) turns the ghost
//                       (Rot.next; put down with r, written as LayoutOps.turnOf has it, as rotateItems does) or
//                       sel (command: rotateItems; a lone falls or fishing chair turned off its lake's edge is
//                       refused, its RED code the status), none of them turns (Catalog.rotOf 1): status rotate.none,
//                       nothing else; delete (command);
//                       dup (command; sel the copies): (1, 1) along, else the first of (1, 0), (0, 1), (2, 0),
//                       (0, 2), (2, 2) where every copy fits (fits, no build), none: status fit.overlap, no command;
//                       a lake or a mountain: a box along each way instead, none: status dup.room (B-04); a lone
//                       falls or fishing chair: back along its edge too, none: its own rule's status;
//                       a top piece alone goes into a free slot of its host; prop { patch, id? } setItem on each of
//                       sel, or on id alone (a lake's switches, patch { o }: GĐ4b Q10) (command); undo, redo;
//                       esc (a drag dropped, else place left, else sel emptied; a question
//                       closed); reset { how, size?, start?, preset? } asks (confirm; how 'size' with another size:
//                       confirmSize, and confirmStart the template start names, 'classic' (Office) unless it is
//                       'blank'; confirmStart { start } changes it; how 'preset' with a template: confirmPreset);
//                       confirmYes does it (default, blank: LayoutOps.reset, the default as a fresh Build open gives
//                       it in the events now, LayoutSeed.dflt; preset: that template at the draft's size, seeded so;
//                       size: LayoutOps.resize, then the template confirmStart names at it, one command; each a
//                       command;
//                       cancel: back to the base, the history gone, closed 'cancel'); confirmNo; view { patch };
//                       prevLoaded { prev } (GET /api/layout/prev's answer); reset { how: 'prev' } asks only when
//                       there is one; its confirmYes is LayoutOps.restore, one command taken whatever the rules say
//                       (the user's own document, as a loaded one: what they find keeps Done off and is listed);
//                       saved { draft } (dirty false when draft is still the state's: the draft the save sent)
//   select { ids }      sel = those of ids the draft holds (an issue's item, from the status list); place left
//   add { d, x, y, f }  addItem there (command; sel the new item): an event's piece on its own cell (the inventory)
//   critters { patch }  LayoutOps.setCritters (command): the animals' panel (web/edit-props.js), { dogs, bears, birds }
//   kcur { tile }       the keyboard's cell cursor (web/edit-keys.js, GĐ5 Task 10 fix round 1): state.kcur, drawn
//                       by the overlay while the Select tool has nothing selected; no command; shown (kcurOff false)
//   kcurOff             the mouse over the island (GĐ5 Task 11): the cursor hidden (kcurOff true), its cell kept
//   pathStyle { st }    the selected path run (state.pathSel, R9 Task 4) painted st: web/edit-path-sel.js, which
//                       also takes delete and esc while a run is selected, and selects one on a Select click
//   statusOff           the status line cleared (its few seconds over, web/office-build-draft.js): no command
//   cancelDrag          the drag dropped (a second finger down: the pinch takes over, web/office-touch.js): no
//                       command, nothing in past
// view.multi (Select many, GĐ4a Q10: the panel's button on a touch screen) is Shift held for down and up, but for a
// down with key (the arrows picking the selection up, web/edit-keys.js).
// After a command that leaves the piece being placed at its limit (its own max, its group's, the island's total:
// atMax), place is left for select: the pointer is the plain one again, no red ghost (placing, a hung piece, a copy).
// The tool pan (web/edit-tools.js): the pointer's down takes nothing (the page pans).
// A command pushes { draft, sel } onto past (the last 200 kept), empties future, calls rebuild once, dirty true. One
// whose result the rules reject (an issue of class reject that the draft before did not have) is not taken: draft,
// built and history stay, status says why. One that changes nothing (delete with nothing selected) is no command.
// A document is never changed in place (web/layout-ops.js), so a snapshot is a reference: 200 of them cost little.
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';
import { LayoutOps } from './layout-ops.js';
import { LayoutRules } from './layout-rules.js';
import { EditCommit } from './edit-commit.js';
import { EditTools } from './edit-tools.js';
import { EditPathSel } from './edit-path-sel.js';
import { LayoutSeed } from './layout-seed.js';
import { LayoutPresets } from './layout-presets.js';

const { commit, firstReject, CAP } = EditCommit;

// Whether one more d would pass a limit of doc (as the inventory greys a piece: web/edit-inventory.js whyOff). O(items)
// per command, never per pointer move.
function atMax(doc, d) {
  const def = Catalog.get(d);
  if (!def) return false;
  let n = 0;
  for (const it of doc.items) if (it.d === d) n++;
  if (n >= Catalog.maxOf(def, doc.size)) return true;
  const c = LayoutRules.counts(doc),
    L = Catalog.limitsOf(doc.size);
  if (def.limit && def.limit !== 'total' && (c[def.limit] || 0) >= L[def.limit]) return true;
  return (c.total || 0) >= L.total;
}
const VIEW = Object.freeze({ grid: true, light: 'auto', hideWalls: false });

function init({ base, baseRev, draft = null, events = [], rebuild, fits = LayoutRules.fits }) {
  const doc = draft || base,
    r = rebuild(doc, null);
  return {
    ...{ base, baseRev, draft: doc, built: r.built, issues: r.issues, past: [], future: [], sel: [] },
    ...{ tool: 'select', placing: null, hover: null, drag: null, confirm: null, view: VIEW, dirty: false },
    ...{ brush: EditTools.BRUSH, zonePick: null, edge: null, erase: false },
    ...{ status: null, closed: null, events, rebuild, fits, kcur: null, kcurOff: false, pin: null },
  };
}

// the build is the draft's (a command builds it), so its byId holds the draft's own items; a hidden one is looked up
const itemOf = (s, id) => {
  const p = s.built.byId.get(id);
  return p ? p.it : s.draft.items.find(it => it.id === id);
};
// The pending codes that still turn a piece's own ghost red (plan Q4, Q8): a falls is put down, or moved alone, only
// onto a lake's water over the sea (falls.shore), a fishing chair only facing a lake's water (chair.water); carried
// off it by its lake, or in a group with it, either is only pending. (A pavilion's codes are rejects: red alone,
// riding its lake it stays on its water.) lake.spill stays listed from GĐ4b B-14, but fits() no longer says it: a lake
// meeting the sea only to the east takes a turned falls there (r 1, GĐ5 Q16), so it goes down and is only pending.
const RED = new Set(['falls.shore', 'chair.water', 'lake.spill']);
const redOf = (issues, group) => firstReject(issues, group) || issues.find(q => RED.has(q.code)) || null;
// The move drag's ghost at to: every item of ids (the pieces riding them aside) where it would stand, then what rides
// them where it would land (B-13: the drop checks them too). A piece on a counter in a group without all its hosts:
// the drop is refused (LayoutOps top.alone): the ghost red.
const ALONE = Object.freeze({ code: 'top.alone', cls: 'reject', id: null, key: 'rules.top.alone' });
function moveFits(s, ids, dx, dy, rides = NONE) {
  for (const id of ids) {
    const it = itemOf(s, id);
    if (it && Array.isArray(it.on) && !it.on.every(h => ids.includes(h))) return ALONE;
  }
  const group = rides.length ? [...ids, ...rides] : ids,
    many = ids.length > 1,
    cands = [];
  for (const id of ids) {
    const it = itemOf(s, id),
      def = it && Catalog.get(it.d);
    if (!it || !def || it.at || def.layer === 'top') continue;
    const cand = { id, d: it.d, x: it.x + dx, y: it.y + dy, r: Rot.of(it, def) };
    if (rides.length) cand.rides = rides;
    // (several, or one with riders: each one's own rules, then one flood for them all, the others off their old
    // cells too and on their new ones: G9)
    if (many || rides.length) cand.group = true;
    // a falls selected with others (its lake among them: Shift-click, a box) is held to B5 as a rider is: refused
    // where it would pour onto the land (alone, redOf's falls.shore turns it red already; GĐ5 FW5 fix round 1, F1);
    // its lake not among them, the status says a falls' own rule, not to move the lake (FW5 review N1)
    if (many && def.id === FALLS && carriedInland(s, cand.x, cand.y, cand.r))
      return ids.some(l => l !== id && LayoutOps.riders(s.draft, l).includes(id)) ? carried(id, cand) : shore(id, cand);
    const why = (many ? firstReject : redOf)(s.fits(s.built, cand), group);
    if (why) return why;
    cands.push(cand);
  }
  for (const id of rides) {
    const why = riderFits(s, ids, id, dx, dy, group, cands);
    if (why) return why;
  }
  return (many || rides.length) && cands.length ? LayoutRules.reachGroup(s.built, cands, group) : null;
}
// A rider (a pavilion, a falls, a fishing chair) where its lake takes it, held to its own rules against the build
// before the move (fits: the moving pieces left out, off their old cells), less what the lake's water carries along:
// a pavilion's or a falls' place on the water (the lake's own rules hold its new cells), a chair's facing it, and the
// ground under the lake's old cells (lawn once it has gone). Its cand joins the group's flood (cands). A hidden piece
// is not checked by the drop either (web/layout-rules.js place()).
const CARRIED = new Set(['fit.ground', 'pavilion.stones', 'pavilion.one']);
const GROUND = new Set(['fit.island', 'fit.ground']);
// A falls its lake carries stays on that lake's water (it rides it); it still pours only over the sea: the cell past
// its +y side (+x turned, r 1: GĐ5 Q16) off the island's land. Carried onto the land, the drag is refused, red, and the
// status says why (GĐ5 FW5 B5: before, the drop went through and the falls poured through the lawn).
const carriedInland = (s, x, y, r) => s.built.island.cells.has(r & 1 ? x + 1 + ',' + y : x + ',' + (y + 1));
const FALLS = 'scenery.falls';
const carried = (id, cand) => ({
  code: 'falls.carried',
  cls: 'reject',
  id,
  key: 'rules.falls.carried',
  cells: [[cand.x, cand.y]],
});
const shore = (id, cand) => ({ ...carried(id, cand), code: 'falls.shore', key: 'rules.falls.shore' });
function riderFits(s, ids, id, dx, dy, group, cands) {
  const it = itemOf(s, id),
    def = it && Catalog.get(it.d);
  if (!it || !def || it.hide || it.at || !Number.isInteger(it.x)) return null;
  const cand = { id, d: it.d, x: it.x + dx, y: it.y + dy, r: Rot.of(it, def), rides: group, group: true };
  if (def.id === FALLS && carriedInland(s, cand.x, cand.y, cand.r)) return carried(id, cand);
  for (const q of s.fits(s.built, cand)) {
    if (q.cls !== 'reject' || (def.ground === 'water' && CARRIED.has(q.code))) continue;
    if (GROUND.has(q.code) && q.cells && q.cells.every(c => underMoved(s, ids, c[0], c[1]))) continue;
    if (firstReject([q], group)) return q;
  }
  cands.push(cand);
  return null;
}
// whether (x, y) is a cell of the mask of a lake or a mountain of ids where it stands now (the scenery never turns)
function underMoved(s, ids, x, y) {
  for (const id of ids) {
    const it = itemOf(s, id),
      def = it && Catalog.get(it.d),
      row = def && def.layer === 'scenery' && def.mask && def.mask[y - it.y];
    if (row && (row[x - it.x] || '.') !== '.') return true;
  }
  return false;
}
const NONE = Object.freeze([]);
// what rides the lakes of ids (LayoutOps.riders), [] for none: once per press
function ridesOf(doc, ids) {
  let out = NONE;
  for (const id of ids)
    for (const r of LayoutOps.riders(doc, id)) if (!ids.includes(r) && !out.includes(r)) out = [...out, r];
  return out;
}
// What rides the lakes of ids and goes with them (LayoutOps.riders) but was not selected: their definitions, each
// once, the pavilion, the falls, the fishing chair in that order (GĐ5 Task 11, g3). Once per delete.
const WITH = ['pavilion', 'scenery.falls', 'fishing-chair'];
function goneWith(doc, ids) {
  const ds = new Set();
  for (const id of ids)
    for (const r of LayoutOps.riders(doc, id)) {
      const it = ids.includes(r) ? null : doc.items.find(q => q.id === r);
      if (it) ds.add(it.d);
    }
  return ds.size ? WITH.filter(d => ds.has(d)).concat([...ds].filter(d => !WITH.includes(d))) : NONE;
}
// What a counter-top piece off every free slot says (the rules' own code: "needs a free spot on a counter").
const SURFACE = Object.freeze({ code: 'fit.surface', cls: 'reject', id: null, key: 'rules.fit.surface' });
const isTop = d => Catalog.get(d)?.layer === 'top';
function placeFits(s, placing, tile, slot) {
  if (isTop(placing.d)) {
    const at = slot || null,
      why = at ? firstReject(s.fits(s.built, { d: placing.d, on: [at.host], slot: at.slot }), null) : SURFACE;
    return { ...placing, to: tile, at, ok: !why, why };
  }
  const why = redOf(s.fits(s.built, { d: placing.d, x: tile.x, y: tile.y, r: placing.r }), null);
  return { ...placing, to: tile, ok: !why, why };
}
const sameTile = (a, b) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
// The stairs' ghost faces the raised floor's edge it is at (GĐ5 FW2 B6): east (r 0) below a raised cell to its west,
// south (r 1) below one to its north; at a corner with both, the edge under the pointer (edge: EditPick.screenToEdge's,
// its cell's own west or north edge) says which; else as it was (R's turn kept). Called when the ghost reaches a new
// cell only, so R turns it on the cell it is on. O(1), no build.
function faced(s, p, tile, edge) {
  if (p.d !== 'stairs' || !tile) return p;
  const sh = s.built.shell,
    g = s.built.grid;
  if (!sh || !g) return p;
  const lv = (x, y) => {
    const i = g.idx(x, y);
    return i < 0 ? -1 : sh.level[i];
  };
  if (lv(tile.x, tile.y) === 1) return p;
  const w = lv(tile.x - 1, tile.y) === 1,
    n = lv(tile.x, tile.y - 1) === 1;
  let r = p.r;
  if (w && !n) r = 0;
  else if (n && !w) r = 1;
  else if (w && n && edge) {
    if (edge.side === 'w' && edge.x === tile.x && edge.y === tile.y) r = 0;
    else if (edge.side === 'n' && edge.x === tile.x && edge.y === tile.y) r = 1;
  }
  return r === p.r ? p : { ...p, r };
}

// Undo or redo: the snapshot taken back, the one left pushed the other way; built again (no rule asked). Dirty only
// while it is not the base: undone back to the base, Cancel has nothing to throw away.
function travel(s, from, to) {
  if (!s[from].length) return s;
  const snap = s[from][s[from].length - 1],
    r = s.rebuild(snap.draft, s);
  return {
    ...s,
    [from]: s[from].slice(0, -1),
    [to]: [...s[to], EditCommit.snap(s)],
    ...{ draft: snap.draft, sel: snap.sel, built: r.built, issues: r.issues, drag: null, status: null },
    pathSel: snap.pathSel || null,
    dirty: snap.draft !== s.base,
  };
}

// The movable items anchored in the box between two cells.
function boxed(s, a, b) {
  const [x0, x1] = a.x < b.x ? [a.x, b.x] : [b.x, a.x],
    [y0, y1] = a.y < b.y ? [a.y, b.y] : [b.y, a.y],
    out = [];
  for (const it of s.draft.items) {
    if (it.at || it.hide || !(it.x >= x0 && it.x <= x1 && it.y >= y0 && it.y <= y1)) continue;
    const def = Catalog.get(it.d);
    if (def && def.movable && def.layer !== 'top') out.push(it.id);
  }
  return out;
}

function down(s, { tile, id, shift: held, key = false, edge = null }) {
  // Select many (view.multi, the panel's button on a touch screen) is Shift held; not for the keyboard's pick-up
  const shift = held || (!!s.view.multi && !key);
  if (s.tool === 'place') {
    const p =
      sameTile(s.placing.to, tile) && s.placing.ok !== undefined
        ? s.placing
        : placeFits(s, faced(s, s.placing, tile, edge), tile, null);
    if (!p.ok) return { ...s, placing: p, status: { code: p.why.code, issue: p.why } };
    const { d, r, c, at } = p;
    if (at)
      return commit({ ...s, placing: p }, doc => LayoutOps.addItem(doc, { d, on: [at.host], slot: at.slot, c, r }));
    // (written as LayoutOps.turnOf has it: r, 0 omitted; a 2-way kit piece f)
    return commit({ ...s, placing: p }, doc => LayoutOps.addItem(doc, { d, x: tile.x, y: tile.y, c, r }));
  }
  if (id && shift) {
    const sel = s.sel.includes(id) ? s.sel.filter(q => q !== id) : [...s.sel, id];
    return { ...s, sel, drag: null, status: null };
  }
  if (id) {
    const sel = s.sel.includes(id) ? s.sel : [id],
      d = sel.length === 1 ? itemOf(s, id)?.d : null,
      drag = { kind: 'move', from: tile, to: tile, ids: sel, ok: true, why: null, rides: ridesOf(s.draft, sel) };
    // a counter-top piece alone goes from slot to slot: where it is until the pointer finds another
    if (d && isTop(d)) Object.assign(drag, { top: true, d, at: null });
    return { ...s, sel, status: null, drag };
  }
  const ids = shift ? s.sel : [];
  return { ...s, status: null, drag: { kind: 'box', from: tile, to: tile, ids, ok: true, why: null } };
}

function move(s, { tile, id = null, lock = null, slot = null, edge = null }) {
  const h = s.hover,
    hover = h && sameTile(h.tile, tile) && h.id === id && h.lock === lock ? h : { tile, id, lock };
  const g = s.drag;
  if (g && g.top) {
    // the slot under the pointer; its own one is no slot to go to (home: a drop there is a click, nothing changes,
    // even for the default's pieces, which stand off their slots)
    const home = !!slot && slot.by === g.ids[0],
      at = home ? null : slot;
    if (g.at === at && g.home === home && sameTile(g.to, tile)) return hover === h ? s : { ...s, hover };
    return { ...s, hover, drag: { ...g, to: tile, at, home, ok: !!at || home, why: at || home ? null : SURFACE } };
  }
  if (g && !sameTile(g.to, tile)) {
    if (g.kind === 'box') return { ...s, hover, drag: { ...g, to: tile } };
    const why = moveFits(s, g.ids, tile.x - g.from.x, tile.y - g.from.y, g.rides);
    return { ...s, hover, drag: { ...g, to: tile, ok: !why, why } };
  }
  if (!g && s.tool === 'place' && (!sameTile(s.placing.to, tile) || (isTop(s.placing.d) && s.placing.at !== slot)))
    return {
      ...s,
      hover,
      placing: placeFits(s, sameTile(s.placing.to, tile) ? s.placing : faced(s, s.placing, tile, edge), tile, slot),
    };
  return hover === h ? s : { ...s, hover };
}

function up(s, { shift: held } = {}) {
  const g = s.drag,
    shift = held || !!s.view.multi;
  if (!g) return s;
  if (g.kind === 'box') {
    const got = boxed(s, g.from, g.to),
      sel = shift ? [...g.ids, ...got.filter(id => !g.ids.includes(id))] : got;
    return { ...s, sel, drag: null };
  }
  const dx = g.to.x - g.from.x,
    dy = g.to.y - g.from.y;
  if (g.top) {
    if (g.at) return commit(s, doc => LayoutOps.moveOn(doc, g.ids[0], g.at.host, g.at.slot));
    // a click (no slot asked yet, or back over its own place) selects; a drop off every surface is refused
    return g.home || (!dx && !dy)
      ? { ...s, drag: null }
      : { ...s, drag: null, status: { code: 'top.host', issue: SURFACE } };
  }
  if (!g.ok || (!dx && !dy)) return { ...s, drag: null };
  return commit(s, doc => LayoutOps.moveItems(doc, g.ids, dx, dy));
}

// Copies of sel: (1, 1) along, else the first step where every copy on a cell fits (no build); a top piece alone
// goes into a free slot of its host whatever the step. One piece alone is held to its placing's rules (redOf: a
// falls only where it pours, a fishing chair only facing a lake); several, to their rejects.
const STEPS = [
  [1, 1],
  [1, 0],
  [0, 1],
  [2, 0],
  [0, 2],
  [2, 2],
];
// A big piece (a lake, a mountain: a stamp wider or deeper than two cells, GĐ4b fix wave B-04) is copied clear of
// itself: its box and a cell along, then two boxes along, east and south first (16 steps; the fits once each, a
// command, never a pointer move; with scenery, a build for each step that fits, for its spill: B12). Where none fits,
// the status says there is no room for it near (DUP_ROOM).
const DUP_ROOM = Object.freeze({ code: 'dup.room', cls: 'reject', id: null, key: 'build.dup.room' });
const RING = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 0],
  [0, -1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];
function stepsOf(cells) {
  let w = 1,
    h = 1;
  for (const it of cells) {
    const size = Catalog.get(it.d)?.size;
    if (size) (w = Math.max(w, size[0])), (h = Math.max(h, size[1]));
  }
  if (w <= 2 && h <= 2) return null;
  const out = [];
  for (const k of [1, 2]) for (const [ux, uy] of RING) out.push([ux * (w + 1) * k, uy * (h + 1) * k]);
  return out;
}
// A lone falls or fishing chair (whose own rule, falls.shore or chair.water, keeps it to a lake's edge) is tried
// back along that edge too; where none fits its rule says why (the first RED code met), not the overlap.
const EDGE = new Set(['scenery.falls', 'fishing-chair']);
const SPILT = new Set(['lake.spill', 'falls.shore']);
const BACK = [...STEPS, [-1, 0], [0, -1], [-2, 0], [0, -2], [-1, 1], [1, -1]];
function dup(s) {
  if (!s.sel.length) return s;
  const cells = [];
  for (const id of s.sel) {
    const it = itemOf(s, id);
    if (it && !it.at && !isTop(it.d)) cells.push(it);
  }
  const big = stepsOf(cells),
    one = cells.length === 1,
    test = one ? redOf : firstReject,
    steps = big || (one && EDGE.has(cells[0].d) ? BACK : cells.length ? STEPS : [[1, 1]]),
    wet = cells.some(it => Catalog.get(it.d)?.layer === 'scenery');
  let red = null;
  for (const [dx, dy] of steps) {
    let why = null;
    for (let i = 0; i < cells.length && !why; i++) {
      const it = cells[i];
      why = test(s.fits(s.built, { d: it.d, x: it.x + dx, y: it.y + dy, r: Rot.of(it, Catalog.get(it.d)) }), null);
    }
    if (!why) {
      const out = commit(
        s,
        doc => LayoutOps.duplicate(doc, s.sel, dx, dy),
        out => out.ids,
      );
      if (!wet) return out;
      // a lake's copy that would spill into the sea, or a falls copied where it lands inland, is never put down:
      // the next step (GĐ5 FW5 B12; its build says so, once a step tried: a command)
      if (out.draft !== s.draft && !out.issues.some(q => SPILT.has(q.code) && out.sel.includes(q.id))) return out;
      continue;
    }
    // a limit, the same at every step, says itself at once
    if (/^limit\./.test(why.code)) return { ...s, status: { code: why.code, issue: why } };
    if (!red && RED.has(why.code)) red = why;
  }
  // nowhere near: the overlap says so; for a big piece, that there is no room beside it; for a piece its own rule
  // held off every step it met, that rule
  const issue = big ? DUP_ROOM : red || { ...SURFACE, code: 'fit.overlap', key: 'rules.fit.overlap' };
  return { ...s, status: { code: issue.code, issue } };
}

// R (step 1, clockwise) or Shift+R (-1) on pieces none of which turns (a tree, a pot, a hung piece: Catalog.rotOf 1):
// nothing changes, the status says why (G8)
const NO_ROT = Object.freeze({ code: 'rotate.none' });
function rotate(s, step) {
  if (s.tool === 'place') {
    const def = Catalog.get(s.placing.d);
    if (!def) return s;
    if (!Catalog.canRotate(def)) return s.status === NO_ROT ? s : { ...s, status: NO_ROT };
    const p = { ...s.placing, r: Rot.next(s.placing.r, def, step) };
    return { ...s, placing: p.to ? placeFits(s, p, p.to, p.at) : p };
  }
  if (!s.sel.length) return s;
  if (!s.draft.items.some(it => s.sel.includes(it.id) && Catalog.canRotate(it.d)))
    return s.status === NO_ROT ? s : { ...s, status: NO_ROT };
  const next = commit(s, doc => LayoutOps.rotateItems(doc, s.sel, step));
  // (a lone falls or fishing chair turned off its lake's edge: refused, as its ghost there is red, GĐ5 Q16; R steps
  // on, the same way, to the next turn whose result passes, so a chair with water on two opposite sides reaches the
  // other with R alone; refused, the first turn's why, only when none does)
  if (next.draft === s.draft || s.sel.length !== 1) return next;
  const id = s.sel[0],
    redOf = n =>
      n.issues.find(q => q.id === id && RED.has(q.code) && !s.issues.some(p => p.id === id && p.code === q.code)),
    red = redOf(next);
  if (!red) return next;
  const it = s.draft.items.find(q => q.id === id),
    n = it ? Catalog.rotOf(it.d) : 1;
  for (let k = 2; k < n; k++) {
    const on = commit(s, doc => LayoutOps.rotateItems(doc, s.sel, k * step));
    if (!redOf(on)) return on;
  }
  return { ...s, status: { code: red.code, issue: red } };
}

// The questions reset asks (anything else is no question).
const ASKS = new Set(['default', 'blank', 'cancel']);
const restoreYes = s => ({
  ...commit(
    { ...s, tool: 'select', placing: null },
    doc =>
      LayoutOps.restore(doc, s.prev, {
        base: s.prev.layout === null ? LayoutSeed.dflt(s.events, 'm') : null,
      }),
    () => [],
    false,
    true,
  ),
  confirm: null,
});
const SIZES = new Set(['xs', 's', 'm', 'l']);
// a size change's start (spec 2026-12-07 §5): a template at the new size (every size has the three), Office unless
// another is named, or 'blank' ('default', the older word, is Office)
const startOf = start => (start === 'blank' ? 'blank' : LayoutPresets.VALID.has(start) ? start : 'classic');
function confirmYes(s) {
  const how = s.confirm;
  if (how === 'size')
    return {
      ...commit(
        { ...s, tool: 'select', placing: null },
        doc => {
          const fresh = LayoutOps.resize(doc, s.confirmSize);
          const start = startOf(s.confirmStart);
          if (start === 'blank') return fresh;
          // (the animals' switches carried over as an empty island's are: LayoutOps.keptCritters)
          const base = LayoutSeed.dflt(s.events, s.confirmSize, start),
            dflt = LayoutOps.reset(fresh, 'default', { base });
          return { ...dflt, critters: LayoutOps.keptCritters(doc, dflt) };
        },
        () => [],
      ),
      confirm: null,
    };
  if (how === 'preset')
    return {
      ...commit(
        { ...s, tool: 'select', placing: null },
        doc => LayoutOps.reset(doc, 'default', { base: LayoutSeed.dflt(s.events, doc.size, s.confirmPreset) }),
        () => [],
      ),
      confirm: null,
    };
  if (how === 'default' || how === 'blank')
    return {
      ...commit(
        { ...s, tool: 'select', placing: null },
        doc => LayoutOps.reset(doc, how, { base: how === 'default' ? LayoutSeed.dflt(s.events, doc.size) : null }),
        () => [],
      ),
      confirm: null,
    };
  if (how === 'prev') return s.prev ? restoreYes(s) : { ...s, confirm: null };
  if (how !== 'cancel') return s;
  const r = s.rebuild(s.base, s);
  return {
    ...s,
    ...{ draft: s.base, built: r.built, issues: r.issues, past: [], future: [], sel: [], drag: null, placing: null },
    ...{ tool: 'select', confirm: null, dirty: false, status: null, closed: 'cancel' },
  };
}

function esc(s) {
  if (s.confirm) return { ...s, confirm: null };
  if (s.drag) return { ...s, drag: null };
  if (s.tool === 'place') return { ...s, tool: 'select', placing: null };
  return s.sel.length ? { ...s, sel: [] } : s;
}

// The building panel pinned (GĐ5 FW2 R3a, B9): state.pin, a cell { x, y } of the building whose panel stays while the
// pointer goes elsewhere (web/edit-shell-panels.js focus: it wins over the hover). A press with Select (no Shift) or
// Floor pins the floor under it, or unpins on the lawn or water; so does pin { tile } (Enter on the keyboard's
// cursor). Unpinned by Esc (once nothing else is to back out of), another tool, or the building gone from the cell
// (an erase, an undo). No command: nothing in past.
const PIN_TOOLS = new Set(['select', 'floor']);
function floorAt(b, t) {
  const g = b && b.grid,
    sh = b && b.shell,
    i = g && sh && t ? g.idx(t.x, t.y) : -1;
  return i >= 0 && sh.bld[i] >= 0;
}
const pinOf = (b, t) => (floorAt(b, t) ? { x: t.x, y: t.y } : null);
function pinned(s, a, out) {
  let pin = out.pin ?? null;
  // (not the keyboard's pick-up of a selection, a.key: an arrow nudging a piece, FW2 review 5)
  if (a.type === 'down' && !a.shift && !a.key && !s.view.multi && PIN_TOOLS.has(s.tool) && a.tile)
    pin = pinOf(out.built, a.tile);
  if (out.tool !== s.tool) pin = null;
  else if (pin && out.built !== s.built && !floorAt(out.built, pin)) pin = null;
  return pin === (out.pin ?? null) ? out : { ...out, pin };
}
// (the Select tool's path run, R9 Task 4: web/edit-path-sel.js, asked first and last)
const reduce = (s, a) => EditPathSel.reduce(s, a) || EditPathSel.after(s, a, reduceOwn(s, a));
function reduceOwn(s, a) {
  if (a.type === 'pin') {
    const pin = s.tool === 'select' ? pinOf(s.built, a.tile) : null;
    return pin === s.pin || (pin && s.pin && sameTile(pin, s.pin)) ? s : { ...s, pin };
  }
  // Esc unpins once there is nothing else to back out of (a question, a drag, a piece placed, a selection, a zone)
  if (a.type === 'esc' && s.pin && !s.confirm && !s.drag && s.tool !== 'place' && !s.sel.length && !s.zonePick)
    return { ...s, pin: null };
  const out = pinned(s, a, step(s, a));
  // the piece being placed at its limit after a command: back to select
  if (out !== s && out.draft !== s.draft && out.tool === 'place' && out.placing && atMax(out.draft, out.placing.d))
    return { ...out, tool: 'select', placing: null };
  return out;
}
function step(s, a) {
  // the shell's tools, a hung piece placed or moved along the walls (web/edit-tools.js)
  const t = EditTools.reduce(s, a);
  if (t) return t;
  switch (a.type) {
    case 'move':
      return move(s, a);
    case 'down':
      return down(s, a);
    case 'up':
      return up(s, a);
    case 'pick':
      return { ...s, tool: 'place', placing: { d: a.d, r: 0, c: a.c }, drag: null, status: null };
    case 'rotate':
      return rotate(s, a.step === -1 ? -1 : 1);
    case 'delete': {
      if (!s.sel.length) return s;
      const out = commit(
          s,
          doc => LayoutOps.removeItems(doc, s.sel),
          () => [],
        ),
        ds = out.draft !== s.draft ? goneWith(s.draft, s.sel) : NONE;
      // (g3: what went with a lake, said in the status line until the next action)
      return ds.length ? { ...out, status: { code: 'removed.with', ds } } : out;
    }
    case 'dup':
      return dup(s);
    case 'prop':
      // (id: that item alone, the lake's switches; else each of sel)
      if (a.id) return commit(s, doc => LayoutOps.setItem(doc, a.id, a.patch));
      return s.sel.length ? commit(s, doc => s.sel.reduce((d, id) => LayoutOps.setItem(d, id, a.patch), doc)) : s;
    case 'critters':
      return commit(s, doc => LayoutOps.setCritters(doc, a.patch));
    case 'select': {
      const has = new Set(s.draft.items.map(it => it.id)),
        sel = (a.ids || []).filter(id => has.has(id));
      return { ...s, sel, tool: 'select', placing: null, drag: null, status: null };
    }
    case 'add':
      return commit(
        { ...s, tool: 'select', placing: null },
        doc => LayoutOps.addItem(doc, { d: a.d, x: a.x, y: a.y, f: a.f || 0 }),
        out => [out.id],
      );
    case 'undo':
      return travel(s, 'past', 'future');
    case 'redo':
      return travel(s, 'future', 'past');
    case 'esc':
      return esc(s);
    case 'kcur':
      // the keyboard's cell cursor (web/edit-keys.js): the same state while it is the same cell, shown
      return sameTile(s.kcur, a.tile) && !s.kcurOff ? s : { ...s, kcur: a.tile || null, kcurOff: false };
    case 'kcurOff':
      // the mouse over the island (web/office-build-input.js): the cursor hidden, its cell kept for the next arrow
      return s.kcur && !s.kcurOff ? { ...s, kcurOff: true } : s;
    case 'statusOff':
      // the status line's few seconds over (web/office-build-draft.js buildTick: spec §4.1); no command
      return s.status ? { ...s, status: null } : s;
    case 'cancelDrag':
      // a second finger down (web/office-touch.js): the drag dropped, no command, nothing in past
      return s.drag ? { ...s, drag: null } : s;
    case 'reset':
      if (a.how === 'size')
        return SIZES.has(a.size) && a.size !== s.draft.size
          ? { ...s, confirm: 'size', confirmSize: a.size, confirmStart: startOf(a.start), drag: null }
          : s;
      if (a.how === 'preset')
        return LayoutPresets.VALID.has(a.preset) ? { ...s, confirm: 'preset', confirmPreset: a.preset, drag: null } : s;
      if (a.how === 'prev') return s.prev ? { ...s, confirm: 'prev', drag: null } : s;
      return ASKS.has(a.how) ? { ...s, confirm: a.how, drag: null } : s;
    case 'confirmYes':
      return confirmYes(s);
    case 'confirmStart':
      // the size's question: from that size's default or an empty island (no command)
      return s.confirm === 'size' ? { ...s, confirmStart: startOf(a.start) } : s;
    case 'prevLoaded':
      return { ...s, prev: a.prev || null };
    case 'confirmNo':
      return s.confirm ? { ...s, confirm: null } : s;
    case 'view':
      return { ...s, view: { ...s.view, ...a.patch } };
    case 'saved':
      // a draft save is async (debounced): only the draft it saved is clean, never a newer edit made meanwhile
      return s.dirty && a.draft === s.draft ? { ...s, dirty: false } : s;
    default:
      return s;
  }
}

export const EditState = { init, reduce, atMax, CAP };
