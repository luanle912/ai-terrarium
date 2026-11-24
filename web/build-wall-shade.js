// The strip behind each tall wall that the dogs keep out of (docs/plans/2026-11-24-island-builder-gd5-plan.md, Q11):
// the walls go down before the sorted sprites, so a dog standing close behind one, in a screen column it covers, would
// be hidden by it. Worked out once per build from the shell's wall runs, by the formula the default office's back and
// left walls had (DogPlaces.hidden before GĐ5 Task 8). Pure: no DOM, no canvas; the server can load it.
//   BuildWallShade.of(shell, blocks, reach)  -> Set<'x,y'>
//     shell   BuildShell.make(): its strips, the runs of tall walls ('wall'; low walls and planters are not in them),
//             door runs included (a door's frame stands as tall as its wall)
//     blocks  BuildSpots.blocks(): the restroom (WC; none: WC.none), whose back wall is one more n run, x0..x1 at y0
//     reach   how many rows behind a wall it hides what stands there (WALL_REACH)
//   An n run x0..x1 (x1 past its last cell) on row y shades every cell (x, y') with y − reach ≤ y' < y and x − y' in
//   [x0 − y − 1, x1 − y + 1]: its screen columns, one either side for slack. A w run y0..y1 on column x likewise, with
//   the axes swapped.
const key = (x, y) => x + ',' + y;

function of(shell, blocks, reach) {
  const out = new Set();
  // an n run (along x) or, with the axes swapped, a w run (along y)
  const run = (u0, u1, v, w) => {
    for (let b = v - reach; b < v; b++)
      for (let a = u0 - v - 1 + b; a <= u1 - v + 1 + b; a++) out.add(w ? key(b, a) : key(a, b));
  };
  for (const s of shell.strips) {
    if (s.side === 'n') run(s.x, s.x + s.n, s.y, false);
    else run(s.y, s.y + s.n, s.x, true);
  }
  const WC = blocks.WC;
  if (WC && !WC.none) run(WC.x0, WC.x1, WC.y0, false);
  return out;
}

export const BuildWallShade = { of };
