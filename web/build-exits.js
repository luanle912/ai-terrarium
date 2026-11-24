// The door each cell's people leave by (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q4, Task 4): the door
// nearest by steps. Pure: no DOM, no canvas, no React; once per build, never per frame.
//   BuildExits.make(shell, grid) -> Int16Array over the grid's cells: the index in shell.doors of the door nearest to
//     someone starting at that cell, counted in the very steps people walk by (grid.canStep, web/build-grid.js) to
//     the door's inner or outer cell (a route's goal: stood on, or stepped onto as the goal), -1 when no door is
//     reached. ONE flood from every door's two cells at once (a queue made once per build), each cell taking the door
//     whose wave comes first; the waves start in shell.doors' order and keep it at every step, so of two doors as
//     near the first in shell.doors wins. A door between two rooms of one building (its outer cell on that
//     building's floor too) is no way out: no wave starts there, though the waves walk through it.
const SIDES = [1, 0, -1, 0, 0, 1, 0, -1];

function make(shell, grid) {
  const { x0, y0, w, h, idx } = grid,
    N = w * h,
    out = new Int16Array(N).fill(-1),
    queue = new Int32Array(N),
    a = [0, 0],
    b = [0, 0];
  let tail = 0;
  const seed = (e, c) => {
    const i = idx(c[0], c[1]);
    if (i < 0 || out[i] >= 0) return;
    out[i] = e;
    queue[tail++] = i;
  };
  for (let e = 0; e < shell.doors.length; e++) {
    const d = shell.doors[e],
      o = idx(d.outer[0], d.outer[1]);
    if (d.bld >= 0 && o >= 0 && shell.bld[o] === d.bld) continue;
    seed(e, d.inner);
    seed(e, d.outer);
  }
  // the seeds are the routes' goals: a step onto one may land on a cell nobody stands on (canStep's `to`)
  const seeds = tail;
  for (let head = 0; head < tail; head++) {
    const i = queue[head],
      e = out[i];
    b[0] = x0 + (i % w);
    b[1] = y0 + ((i / w) | 0);
    for (let s = 0; s < 8; s += 2) {
      a[0] = b[0] - SIDES[s];
      a[1] = b[1] - SIDES[s + 1];
      const j = idx(a[0], a[1]);
      if (j < 0 || out[j] >= 0 || !grid.canStep(a, b, head < seeds ? b : undefined)) continue;
      out[j] = e;
      queue[tail++] = j;
    }
  }
  return out;
}

export const BuildExits = { make };
