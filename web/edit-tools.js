// The builder's shell tools (docs/specs/2026-11-20-island-builder-design.md §7.1, 7.2; docs/plans/2026-11-20-island-
// builder-gd3-plan.md, Task 13): Floor, Path, Flower, Wall, the pieces hung on the walls and Zone. Pure: no
// office-scene, no React, no DOM. EditState.reduce (web/edit-state.js) hands it every action first.
//   EditTools.reduce(state, action) -> State | null: null when the action is not the tools' (EditState goes on)
//   EditTools.BRUSH   the brush at init: { floor: { st, c, lv }, path: { st }, cover: 'flower', wall: { k, st, c } };
//                     floor lv null: the level of the building the stroke touches (LayoutOps.paintFloor's own rule,
//                     read here off the build: BuildShell's buildings are in the order of their first cells), flat
//                     for a new one
//   EditTools.TOOLS   the tools: pan (the left button drags the camera: the page's, web/office-build-input.js; the
//                     reducer takes no stroke and no box), select, and the shell's floor, path, cover, wall, zone
// Actions (besides EditState's; the page's pointer actions carry edge, EditPick.screenToEdge's reused record, read
// at once and never kept, and erase: Alt held at the press):
//   tool { tool }       one of TOOLS; a drag, the piece being placed and the zone asked about dropped
//   erase { on? }       the Erase toggle (floor, path, cover, wall; state.erase): a stroke erases like Alt; reset by
//                       another tool (tool), set or cleared by the Grass swatch
//   brush { patch }     { floor?, path?, cover?, wall? } each merged into the brush (cover: a kind)
//   move { tile, edge } wall, no drag: state.edge the key of the edge under the pointer (null: none near; the same
//                       state while it is the same edge); floor, path, cover: a rect drag's corner (drag.rect the
//                       cells between the two, half open);
//                       wall: a line drag along its own line (an n line keeps its y, a w line its x; the pointer's
//                       cell says how far): drag.e, drag.n; ok, why by LayoutRules.fitsShell (floor.margin,
//                       wall.island; nothing for an erase, a path, cover), no build; a floor stroke whose only
//                       refusal is floor.margin on some of its cells is ok, those cells drag.drop (left out at the
//                       up, status floor.clipped then: GĐ5 FW2 B7). A hung piece placed: placing.at
//                       the edge under the pointer (null: none near, fit.mount); dragged: drag.at (fitsShell mount:
//                       fit.mount with args.why)
//   down { tile, edge, erase, id, shift }  floor, path, cover: a rect drag (erase: the stroke erases); wall: a line
//                       drag from the edge under the pointer (none: nothing); zone: on a work zone zonePick
//                       { zone, cell } (the project panel, Task 15), else status zone.cell; a hung piece placed:
//                       addMount / addDoor on placing.at (command); select, on a hung piece (no Shift): it is
//                       selected and dragged along the walls (drag.kind 'move', hung, at, home)
//   up                  a rect: paintFloor / eraseFloor, paintPath / erasePath, paintCover (k or null); a line:
//                       drawWall / eraseWall; a hung piece: moveMount when it left its edge; one command, built once,
//                       the zones' projects carried over it (LayoutOps.carryZones). A stroke the rules refuse: no
//                       command, status says why (its own code: floor.margin, wall.island, fit.mount)
//   zone { project }    setZone of zonePick's cell (null: the project taken off; command), zonePick closed
//   level { lv }        setLevel of the pinned building (state.pin, EditState), else the one under the pointer
//                       (hover.tile; command)
//   esc                 zonePick closed, else a shell tool's drag dropped, else the tool (pan too) left for select
// Cost of a move: one fitsShell when the stroke's cells or edges changed (its ok/why), a new drag record; no build,
// no flood; the edge key is EditPick's (made once per edge).
import { Catalog } from './catalog.js';
import { LayoutOps } from './layout-ops.js';
import { LayoutRules } from './layout-rules.js';
import { EditCommit } from './edit-commit.js';

const { commit, firstReject } = EditCommit;
const SHELL = new Set(['floor', 'path', 'cover', 'wall', 'zone']),
  RECT = new Set(['floor', 'path', 'cover']),
  TOOLS = Object.freeze(['pan', 'select', ...SHELL]);
const BRUSH = Object.freeze({
  floor: Object.freeze({ st: 'wood-light', c: 0, lv: null }),
  path: Object.freeze({ st: 'stone' }),
  cover: 'flower',
  wall: Object.freeze({ k: 'wall', st: 'white', c: 0 }),
});
// no edge under the pointer: the piece hangs on no wall
const NO_EDGE = Object.freeze({
  ...{ code: 'fit.mount', cls: 'reject', id: null, key: 'rules.fit.mount' },
  args: Object.freeze({ why: 'wall' }),
});
const ZONE_CELL = Object.freeze({ code: 'zone.cell' });

const hungDef = d => {
  const def = Catalog.get(d);
  return def && LayoutOps.isHung(def) ? def : null;
};
const isDoor = d => typeof d === 'string' && d.startsWith('door.');
const sameTile = (a, b) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
const placingHung = s => s.tool === 'place' && !!s.placing && !!hungDef(s.placing.d);
const refused = (s, why) => ({ ...s, drag: null, status: { code: why.code, issue: why } });

// The hover as EditState keeps it: the same record while nothing in it changed.
function hoverOf(s, { tile, id = null, lock = null }) {
  const h = s.hover;
  return h && sameTile(h.tile, tile) && h.id === id && h.lock === lock ? h : { tile, id, lock };
}
const withHover = (s, a) => {
  const hover = hoverOf(s, a);
  return hover === s.hover ? s : { ...s, hover };
};

// --- the checks while dragging (no build)
const shellWhy = (s, cand) => firstReject(LayoutRules.fitsShell(s.built, cand), null);
function rectOf(a, b) {
  const x0 = Math.min(a.x, b.x),
    y0 = Math.min(a.y, b.y);
  return [x0, y0, Math.max(a.x, b.x) + 1, Math.max(a.y, b.y) + 1];
}
// The explicit level of a floor stroke (brush lv 0 | 1), else undefined: Auto takes the touched building's own
const levelOf = (s, g) => (g.tool === 'floor' && !g.erase && s.brush.floor.lv !== null ? s.brush.floor.lv : undefined);
function rectDrag(s, g, to) {
  const rect = rectOf(g.from, to),
    list = LayoutRules.fitsShell(s.built, { kind: g.tool, rect, erase: g.erase, lv: levelOf(s, g) }),
    why = firstReject(list, null);
  // A floor stroke over the shore margin (floor.margin, its only refusal) keeps its other cells: drop the margin's,
  // why the reason the status line names (GĐ5 FW2 B7); all of it in the margin: refused
  if (why && why.code === 'floor.margin' && g.tool === 'floor' && list.every(q => q === why || q.cls !== 'reject')) {
    const n = (rect[2] - rect[0]) * (rect[3] - rect[1]);
    if (why.cells && why.cells.length < n) return { ...g, to, rect, ok: true, why, drop: why.cells };
  }
  return { ...g, to, rect, ok: !why, why, drop: null };
}
// The rows of rect less the cells of drop, as rectangles one row high (the runs between them); O(rect)
function runsOf(rect, drop) {
  const out = [],
    off = new Set();
  for (const c of drop) off.add(c[0] + ',' + c[1]);
  for (let y = rect[1]; y < rect[3]; y++) {
    let x0 = null;
    for (let x = rect[0]; x <= rect[2]; x++) {
      const on = x < rect[2] && !off.has(x + ',' + y);
      if (on && x0 === null) x0 = x;
      else if (!on && x0 !== null) out.push([x0, y, x, y + 1]), (x0 = null);
    }
  }
  return out;
}
// a line from its first edge (x, y on side) to `along` (x for an n line, y for a w one)
function lineDrag(s, g, along) {
  const a = Math.min(g.a0, along),
    n = Math.abs(along - g.a0) + 1,
    e = g.side === 'n' ? a + ',' + g.y + ',n' : g.x + ',' + a + ',w',
    why = shellWhy(s, { kind: 'wall', e, n, erase: g.erase });
  return { ...g, a: along, e, n, ok: !why, why };
}
const mountWhy = (s, d, at, id = null) =>
  at ? shellWhy(s, { kind: 'mount', d, at, id, u: 0, erase: false }) : NO_EDGE;

// --- the tool, the brush
function setTool(s, tool) {
  if (!TOOLS.includes(tool)) return s;
  // the Erase toggle belongs to the tool it was turned on in: another tool, off
  const erase = tool === s.tool && !!s.erase;
  return { ...s, tool, erase, placing: null, drag: null, zonePick: null, edge: null, status: null };
}
// The Erase toggle (floor, path, cover, wall): on, a stroke erases as with Alt (drag.erase, the one way). { on } sets
// (the Grass swatch), none flips it. A stroke begun is left as it is (its erase was fixed at the press).
const ERASABLE = new Set(['floor', 'path', 'cover', 'wall']);
function setErase(s, on) {
  if (!ERASABLE.has(s.tool)) return s;
  const e = typeof on === 'boolean' ? on : !s.erase;
  return e === !!s.erase ? s : { ...s, erase: e };
}
function setBrush(s, patch) {
  const b = { ...s.brush };
  for (const k of ['floor', 'path', 'wall']) if (patch && patch[k]) b[k] = { ...b[k], ...patch[k] };
  if (patch && patch.cover && Catalog.COVER.has(patch.cover)) b.cover = patch.cover;
  return { ...s, brush: b };
}

// The level a floor stroke over rect takes with brush lv null: the first building it touches (a cell in it or beside
// it across a side), in BuildShell's order (by first cell), its level; a building of both levels: null (the op works
// it out); none: 0. O(the rectangle's ring).
function levelFor(s, [x0, y0, x1, y1]) {
  const sh = s.built.shell,
    g = s.built.grid;
  if (!sh || !g) return null;
  let k = -1;
  for (let y = y0 - 1; y <= y1; y++)
    for (let x = x0 - 1; x <= x1; x++) {
      if ((x < x0 || x >= x1) && (y < y0 || y >= y1)) continue;
      const i = g.idx(x, y),
        b = i < 0 ? -1 : sh.bld[i];
      if (b >= 0 && (k < 0 || b < k)) k = b;
    }
  if (k < 0) return 0;
  const lv = sh.buildings[k].lv;
  return lv === 0 || lv === 1 ? lv : null;
}

// --- the strokes' commands
function strokeOp(s, g) {
  const b = s.brush;
  if (g.kind === 'line')
    return g.erase ? doc => LayoutOps.eraseWall(doc, g.e, g.n) : doc => LayoutOps.drawWall(doc, g.e, g.n, b.wall);
  const r = g.rect;
  if (g.tool === 'floor') {
    if (g.erase) return doc => LayoutOps.eraseFloor(doc, r);
    const lv = b.floor.lv === null ? levelFor(s, r) : b.floor.lv,
      st = { ...b.floor, lv };
    if (g.drop) {
      // (the margin's cells left out, B7: the rest laid row by row, one command)
      const runs = runsOf(r, g.drop);
      return doc => runs.reduce((d, q) => LayoutOps.paintFloor(d, q, st), doc);
    }
    return doc => LayoutOps.paintFloor(doc, r, st);
  }
  if (g.tool === 'path')
    return g.erase ? doc => LayoutOps.erasePath(doc, r) : doc => LayoutOps.paintPath(doc, r, b.path);
  return doc => LayoutOps.paintCover(doc, r, g.erase ? null : b.cover);
}

// --- the pointer
function down(s, a) {
  const { tile, edge = null, erase = false } = a;
  if (RECT.has(s.tool)) {
    const g = { kind: 'rect', tool: s.tool, from: tile, to: null, ids: [], erase: !!erase || !!s.erase };
    return { ...s, status: null, drag: rectDrag(s, g, tile) };
  }
  if (s.tool === 'wall') {
    if (!edge) return s.drag || s.status ? { ...s, drag: null, status: null } : s;
    const a0 = edge.side === 'n' ? edge.x : edge.y,
      g = { kind: 'line', side: edge.side, x: edge.x, y: edge.y, a0, from: tile, ids: [], erase: !!erase || !!s.erase };
    return { ...s, status: null, drag: lineDrag(s, g, a0) };
  }
  if (s.tool === 'zone') {
    const k = s.built.zoneAt ? s.built.zoneAt(tile.x, tile.y) : -1,
      z = k >= 0 ? s.built.zones[k] : null;
    if (!z || !z.work) return { ...s, zonePick: null, status: ZONE_CELL };
    return { ...s, zonePick: { zone: k, cell: [tile.x, tile.y] }, status: null };
  }
  if (placingHung(s)) {
    const p = s.placing,
      at = edge ? edge.e : p.at || null,
      why = at === p.at && p.ok !== undefined ? p.why : mountWhy(s, p.d, at),
      placing = { ...p, at, ok: !why, why };
    if (why) return { ...s, placing, status: { code: why.code, issue: why } };
    const { d } = p,
      op = isDoor(d) ? doc => LayoutOps.addDoor(doc, { d, at }) : doc => LayoutOps.addMount(doc, { d, at });
    return commit({ ...s, placing }, op, undefined, true);
  }
  // select: a hung piece is dragged along the walls (moveMount), not over the cells
  if (s.tool === 'select' && a.id && !a.shift) {
    const p = s.built.byId.get(a.id),
      it = p ? p.it : s.draft.items.find(q => q.id === a.id);
    if (!it || typeof it.at !== 'string' || !hungDef(it.d)) return null;
    const drag = { kind: 'move', hung: true, ids: [a.id], d: it.d, from: tile, to: tile, at: it.at, home: it.at };
    return { ...s, sel: [a.id], status: null, drag: { ...drag, ok: true, why: null } };
  }
  return null;
}

function move(s, a) {
  const g = s.drag,
    { tile, edge = null } = a;
  if (g && g.kind === 'rect') {
    if (sameTile(g.to, tile)) return withHover(s, a);
    return { ...s, hover: hoverOf(s, a), drag: rectDrag(s, g, tile) };
  }
  if (g && g.kind === 'line') {
    const along = g.side === 'n' ? tile.x : tile.y;
    if (along === g.a) return withHover(s, a);
    return { ...s, hover: hoverOf(s, a), drag: lineDrag(s, g, along) };
  }
  if (g && g.hung) {
    const at = edge ? edge.e : g.at;
    if (at === g.at) return withHover(s, a);
    const why = at === g.home ? null : mountWhy(s, g.d, at, g.ids[0]);
    return { ...s, hover: hoverOf(s, a), drag: { ...g, to: tile, at, ok: !why, why } };
  }
  if (placingHung(s)) {
    const p = s.placing,
      at = edge ? edge.e : null;
    if (at === p.at && p.ok !== undefined) return withHover(s, a);
    const why = mountWhy(s, p.d, at);
    return { ...s, hover: hoverOf(s, a), placing: { ...p, at, ok: !why, why } };
  }
  // the wall tool, no drag: the edge under the pointer (its key; the overlay lights it)
  if (s.tool === 'wall') {
    const e = edge ? edge.e : null,
      h = withHover(s, a);
    return e === s.edge ? h : { ...h, edge: e };
  }
  return withHover(s, a);
}

function up(s) {
  const g = s.drag;
  if (!g) return s;
  if (g.hung) {
    if (g.at === g.home) return { ...s, drag: null };
    if (!g.ok) return refused(s, g.why);
    return commit(s, doc => LayoutOps.moveMount(doc, g.ids[0], g.at), undefined, true);
  }
  if (!g.ok) return refused(s, g.why);
  const out = commit(s, strokeOp(s, g), undefined, true);
  // (cells left out of a floor stroke: the status line says why, until the next action, B7)
  return g.drop && out.draft !== s.draft ? { ...out, status: { code: 'floor.clipped', issue: g.why } } : out;
}

// --- the zone's project, the building's level
function chooseZone(s, project) {
  const z = s.zonePick;
  if (!z) return s;
  const out = commit(s, doc => LayoutOps.setZone(doc, z.cell, project ?? null, s.built.zones));
  return { ...out, zonePick: null };
}
function level(s, lv) {
  // the pinned building's (GĐ5 FW2 R3a: its panel's switch), else the one under the pointer
  const t = s.pin || (s.hover && s.hover.tile);
  if (!t) return s;
  return commit(s, doc => LayoutOps.setLevel(doc, [t.x, t.y], lv), undefined, true);
}

function esc(s) {
  if (s.zonePick) return { ...s, zonePick: null };
  if (s.tool === 'pan') return { ...s, tool: 'select', status: null };
  if (!SHELL.has(s.tool) && !(s.drag && s.drag.hung)) return null;
  if (s.drag) return { ...s, drag: null };
  return { ...s, tool: 'select', status: null };
}

// Whose the pointer is: a shell tool's, a hung piece's (placed or dragged).
const pointerMine = s => SHELL.has(s.tool) || placingHung(s) || (!!s.drag && (s.drag.hung || !!s.drag.tool));

function reduce(s, a) {
  switch (a.type) {
    case 'tool':
      return setTool(s, a.tool);
    case 'brush':
      return setBrush(s, a.patch);
    case 'erase':
      return setErase(s, a.on);
    case 'zone':
      return chooseZone(s, a.project);
    case 'level':
      return a.lv === 0 || a.lv === 1 ? level(s, a.lv) : s;
    case 'esc':
      return s.confirm ? null : esc(s);
    case 'down':
      // the pan tool: the page drags the camera; nothing is picked, stroked or boxed
      return s.tool === 'pan' ? s : down(s, a);
    case 'move':
      return pointerMine(s) ? move(s, a) : null;
    case 'up':
      return pointerMine(s) ? up(s) : null;
    default:
      return null;
  }
}

export const EditTools = { reduce, BRUSH, TOOLS };
