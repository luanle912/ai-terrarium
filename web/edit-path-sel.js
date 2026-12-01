// The Select tool's path run (docs/specs/2026-11-25-build-panel-b-design.md §4.4; R9 Task 4). Pure: no office-scene,
// no React, no DOM. EditState.reduce (web/edit-state.js) asks it first (reduce) and last (after).
//   state.pathSel  { path, st, edges } | null (absent: none): the run selected, EditPick.pathRun's record (path its
//                  cells [[x, y]] in (y, x) order, st their style, edges its outline, worked out once at the click: the
//                  overlay draws them, web/edit-overlay-shell.js, and allocates nothing). Never with an item: sel is []
//                  while it is set. It is in the history's snapshots ({ draft, sel, pathSel }: web/edit-commit.js,
//                  EditState travel), so one Undo of "Delete this run" brings the run back selected
//   EditPathSel.reduce(state, action) -> State | null: null when the action is not its own (EditState goes on); with a
//                  run selected: delete (Delete, "Delete this run") its cells erased (LayoutOps.erasePath, one per row
//                  segment; one command, the run unselected); pathStyle { st } its cells painted st (LayoutOps.
//                  paintPath, one per row segment; one command, the run kept selected in its new style, worked out
//                  again: one beside it of that style joins it); esc (no
//                  question, no drag) the run unselected
//   EditPathSel.after(before, action, state) -> State: a Select click (a box drag's up on the cell it went down on, no
//                  Shift, Select many off) that took no item: the path run of that cell selected (none: null); a
//                  box drag that went further: none. A run selected is dropped by an item selected, another tool, a
//                  select action (← Inventory, the issues' list) and any other change of the draft but undo and redo,
//                  which take the snapshot's own
//   EditPathSel.segments(path) -> [[x0, y, x1]]  the cells as row segments, half open
// Cost: the flood once per click on a path (O(cells of the run)), nothing per pointer move.
import { Catalog } from './catalog.js';
import { LayoutOps } from './layout-ops.js';
import { EditCommit } from './edit-commit.js';
import { EditPick } from './edit-pick.js';

const { commit } = EditCommit;
const NONE = () => [];

function segments(path) {
  const out = [];
  let seg = null;
  for (const [x, y] of path) {
    if (seg && seg[1] === y && seg[2] === x) seg[2] = x + 1;
    else out.push((seg = [x, y, x + 1]));
  }
  return out;
}
const eachRow = (path, f) => doc => segments(path).reduce((d, [x0, y, x1]) => f(d, [x0, y, x1, y + 1]), doc);

function reduce(s, a) {
  const r = s.pathSel;
  if (!r) return null;
  switch (a.type) {
    case 'delete': {
      const out = commit(
        s,
        eachRow(r.path, (d, rect) => LayoutOps.erasePath(d, rect)),
        NONE,
      );
      return out.draft === s.draft ? out : { ...out, pathSel: null };
    }
    case 'pathStyle': {
      if (a.st === r.st || !Catalog.PATH_STYLES.includes(a.st)) return s;
      const out = commit(
        s,
        eachRow(r.path, (d, rect) => LayoutOps.paintPath(d, rect, { st: a.st })),
        NONE,
      );
      if (out.draft === s.draft) return out;
      // (the run again from one of its cells: a style shared with a run beside it joins the two, T4 review 2)
      const [x, y] = r.path[0];
      return { ...out, pathSel: EditPick.pathRun(out.draft, x, y) || { ...r, st: a.st } };
    }
    case 'esc':
      return s.confirm || s.drag ? null : { ...s, pathSel: null };
    default:
      return null;
  }
}

const sameCell = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
function after(s, a, out) {
  const g = s.drag;
  if (a.type === 'up' && g && g.kind === 'box' && s.tool === 'select' && out.tool === 'select') {
    const click = sameCell(g.from, g.to) && !a.shift && !s.view.multi && !out.sel.length,
      run = click ? EditPick.pathRun(out.draft, g.from.x, g.from.y) : null;
    return run || out.pathSel ? { ...out, pathSel: run } : out;
  }
  const r = out.pathSel;
  if (!r) return out;
  const travel = a.type === 'undo' || a.type === 'redo';
  if (out.sel.length || out.tool !== 'select' || a.type === 'select' || (out.draft !== s.draft && !travel))
    return { ...out, pathSel: null };
  return out;
}

export const EditPathSel = { reduce, after, segments };
