// The builder's keyboard placing (docs/plans/2026-11-24-island-builder-gd5-plan.md Q13, GĐ4a audit G10): while a
// piece is placed or something is selected, the arrows move the ghost (or the selection) one cell along the grid's
// axes, Enter places it (or drops the move: one command), Esc backs out (EditState's own esc, the page's). Every key is
// EditState's own actions (move, down, up), so the rules, the ghost's check (fits), its red or green and the status
// line's reason are the mouse's, and so is "back to Select at the max". Pure: no office-scene, no React, no DOM.
//   EditKeys.step(key) -> [dx, dy] | null   ↑ (0, -1), → (+1, 0), ↓ (0, +1), ← (-1, 0) (the screen's diagonals)
//   EditKeys.modeOf(state) -> 'drag' | 'place' | 'sel' | 'cursor' | null  what the keys do now (below)
//   EditKeys.cursorOf(state) -> tile | null  where the keys stand: the drag's cell (a keyboard move), the ghost's
//                     (placing.to), the anchor of the first selected piece that goes over the cells, the Select tool's
//                     cell cursor (state.kcur); null for none (the page then hands the cell in the middle of the view)
//   EditKeys.actions(state, key, cursor) -> { actions, cursor, pick? }  the EditState actions for key, cursor where
//                     the keys stand when the state has no place of its own (cursorOf's null: the middle of the view);
//                     every list but an empty one ends with kcur { tile } (the cursor follows the keys: after a
//                     move or a placing, Esc leaves it where the keys last were):
//                     placing: an arrow is move { tile: cursor + d }; Enter down { tile } then up (no ghost yet:
//                     move { tile: cursor } only, so nothing lands unseen);
//                     a selection, no drag: an arrow is down { tile: its anchor, id, key } then move (the keyboard's
//                     drag; key: Select many does not turn the press into a toggle); Enter nothing;
//                     a move drag (the keyboard's: the page never asks while the mouse holds one): an arrow is move,
//                     Enter up (on a red cell nothing: the drag stays, the status line saying why, until Esc);
//                     the Select tool, nothing selected, no drag (fix round 1: cursor): an arrow moves the cell
//                     cursor (kcur, kept inside the grid's box, GĐ5 Task 11: from a middle of the view off it, the
//                     box's nearest cell); Enter with no cursor yet shows it (kcur only), else pin { tile } (the
//                     building there pinned, its panel shown; off the floors unpinned: GĐ5 FW2 B9) and pick: the
//                     cursor's cell, where the page picks as a click there does (EditPick, the front-most piece
//                     first) and selects what it finds; the mouse over the island hides it (EditState kcurOff),
//                     the next arrow shows it again;
//                     anything else (a shell tool, the pan tool, a box drag, a piece hung on a wall or set on a
//                     counter, which the mouse places by edge and slot): no action, the page pans for an arrow.
//                     W A S D are never an action (they always pan).
//   EditKeys.catStep(ids, id, e) -> id | null  the inventory's category column (R9 Task 2): Tab is the next category,
//                     Shift+Tab the one before, from id in ids; null past the first or last (the focus then leaves as
//                     the browser has it) or for any other key
//   EditKeys.isFind(e) -> boolean  "/" with no Ctrl, Cmd or Alt: the page puts the focus in the inventory's search
//                     box (never while typing in a text field: the page's own guard comes first)
//   EditKeys.rotate(e) -> { type: 'rotate', step } | null  R: step 1 (clockwise), Shift+R: step -1; with Ctrl, Cmd
//                     or Alt, or another key: null (the ghost or the selection turned: EditState rotate)
// Cost: per key press, a tile and an action or two (as a pointer move that changes the cell); nothing per frame.
import { Catalog } from './catalog.js';
import { EditPick } from './edit-pick.js';
import { LayoutOps } from './layout-ops.js';

const UP_ = Object.freeze([0, -1]),
  RIGHT = Object.freeze([1, 0]),
  DOWN_ = Object.freeze([0, 1]),
  LEFT = Object.freeze([-1, 0]);
function step(key) {
  switch (key) {
    case 'ArrowUp':
      return UP_;
    case 'ArrowRight':
      return RIGHT;
    case 'ArrowDown':
      return DOWN_;
    case 'ArrowLeft':
      return LEFT;
    default:
      return null;
  }
}
const UP = Object.freeze({ type: 'up' });
const NONE = Object.freeze({ actions: Object.freeze([]), cursor: null });

// a piece that goes over the cells (not hung on a wall's edge, not set into a counter's slot)
const onCells = d => {
  const def = Catalog.get(d);
  return !!def && def.layer !== 'top' && !LayoutOps.isHung(def);
};
const itemOf = (s, id) => {
  const p = s.built.byId.get(id);
  return p ? p.it : s.draft.items.find(it => it.id === id);
};
// the first selected piece the keys move by (on a cell of its own, movable)
function anchorOf(s) {
  for (const id of s.sel) {
    const it = itemOf(s, id);
    if (!it || it.at || !Number.isInteger(it.x) || !Number.isInteger(it.y) || !onCells(it.d)) continue;
    if (Catalog.get(it.d).movable) return it;
  }
  return null;
}
// what the keys do now: 'drag', 'place', 'sel', 'cursor' or null (none: the arrows pan)
function modeOf(s) {
  const g = s.drag;
  if (g) return g.kind === 'move' && !g.top && !g.hung ? 'drag' : null;
  if (s.tool === 'place') return s.placing && onCells(s.placing.d) ? 'place' : null;
  if (s.tool !== 'select') return null;
  if (!s.sel.length) return 'cursor';
  return anchorOf(s) ? 'sel' : null;
}
// the cell (x, y) as the picking gives it (z: a raised floor's height there)
const tileAt = (s, x, y) => ({ x, y, z: EditPick.raisedOf(s.built)(x, y) ? 8 : 0 });
// the cursor's cell kept inside the grid's box (GĐ5 Task 11: it never walks off the island's frame)
const clamp = (v, lo, n) => (v < lo ? lo : v >= lo + n ? lo + n - 1 : v);
function onGrid(s, x, y) {
  const g = s.built && s.built.grid;
  return g ? tileAt(s, clamp(x, g.x0, g.w), clamp(y, g.y0, g.h)) : tileAt(s, x, y);
}
const moveTo = tile => ({ type: 'move', tile, id: null, lock: null, slot: null, edge: null });
const kcur = tile => ({ type: 'kcur', tile });
const out = (actions, cursor) => ({ actions, cursor });

function cursorOf(s) {
  const m = modeOf(s);
  if (m === 'drag') return s.drag.to;
  if (m === 'place') return s.placing.to || null;
  if (m === 'sel') {
    const it = anchorOf(s);
    return tileAt(s, it.x, it.y);
  }
  return m === 'cursor' ? s.kcur || null : null;
}

function actions(s, key, cursor) {
  const d = step(key),
    enter = key === 'Enter';
  if (!d && !enter) return NONE;
  const m = modeOf(s);
  if (m === 'place') {
    const at = s.placing.to || cursor;
    if (!at) return NONE;
    if (enter) {
      if (!s.placing.to) return out([moveTo(at), kcur(at)], at);
      return out([{ type: 'down', tile: at, id: null, shift: false }, UP, kcur(at)], at);
    }
    const t = tileAt(s, at.x + d[0], at.y + d[1]);
    return out([moveTo(t), kcur(t)], t);
  }
  if (m === 'drag') {
    // (on a red cell nothing: the drag stays, its reason in the status line; Esc drops it)
    if (enter) return s.drag.ok ? out([UP, kcur(s.drag.to)], s.drag.to) : NONE;
    const t = tileAt(s, s.drag.to.x + d[0], s.drag.to.y + d[1]);
    return out([moveTo(t), kcur(t)], t);
  }
  if (m === 'sel' && !enter) {
    const it = anchorOf(s),
      from = tileAt(s, it.x, it.y),
      t = tileAt(s, it.x + d[0], it.y + d[1]);
    return out([{ type: 'down', tile: from, id: it.id, shift: false, key: true }, moveTo(t), kcur(t)], t);
  }
  if (m === 'cursor') {
    const at = s.kcur || (cursor && onGrid(s, cursor.x, cursor.y));
    if (!at) return NONE;
    // (Enter on a cell: the building there pinned, its panel shown, or unpinned off the floors: GĐ5 FW2 B9)
    if (enter) return s.kcur ? { actions: [{ type: 'pin', tile: at }], cursor: at, pick: at } : out([kcur(at)], at);
    const t = onGrid(s, at.x + d[0], at.y + d[1]);
    return out([kcur(t)], t);
  }
  return NONE;
}

function catStep(ids, id, e) {
  if (!e || e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return null;
  const i = ids.indexOf(id),
    j = i + (e.shiftKey ? -1 : 1);
  return i < 0 || j < 0 || j >= ids.length ? null : ids[j];
}
const isFind = e => !!e && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
// R turns clockwise, Shift+R counter-clockwise (EditState rotate); with Ctrl, Cmd or Alt it is not the builder's
const CW = Object.freeze({ type: 'rotate', step: 1 }),
  CCW = Object.freeze({ type: 'rotate', step: -1 });
const rotate = e =>
  !e || (e.key !== 'r' && e.key !== 'R') || e.ctrlKey || e.metaKey || e.altKey ? null : e.shiftKey ? CCW : CW;

export const EditKeys = { step, modeOf, cursorOf, actions, catStep, isFind, rotate };
