// The cutaway (GĐ3 Task 15b, carry Must 1): outside Build mode a whole wall on a building's south or east outer edge
// (the faces toward the viewer) is drawn cut down to a low wall's height, so the rooms behind it show ("dollhouse").
// Worked out once per Built (ShellPaint's plan, web/shell-paint.js); a frame only reads whether the office is building.
// In Build mode every wall stands whole (and Hide walls works as before). On a cut wall a door keeps its way in as a
// sill and a low frame (BuildArt.sill); what hangs on it above the cut is not drawn. The default office has no whole
// wall on a south or east outer edge (its fronts are low glass), so its picture does not change.
//   ShellCut.fronts(built)  the Set of shell.strips on such an edge: every edge of the strip has a floor cell of a
//                           building behind it (the cell north of an n edge, west of a w edge) and no cell of that
//                           building in front of it. Once per Built (kept weakly)
//   ShellCut.frontEdges(built)  the edge keys ('x,y,side') of those strips: what hangs or is dressed there (a
//                           window, a clock, its floor light, a garland's wall: web/office-instances.js) is left out
//                           while the walls are cut. Once per Built (kept weakly)
const FRONTS = new WeakMap();
function fronts(built) {
  let set = FRONTS.get(built);
  if (set) return set;
  set = new Set();
  const { shell, grid } = built;
  if (shell && grid)
    for (const s of shell.strips) {
      const n = s.side === 'n';
      let all = true;
      for (let k = 0; k < s.n && all; k++) {
        const x = n ? s.x + k : s.x,
          y = n ? s.y : s.y + k,
          i = n ? grid.idx(x, y - 1) : grid.idx(x - 1, y),
          o = grid.idx(x, y),
          b = i < 0 ? -1 : shell.bld[i];
        if (b < 0 || (o >= 0 && shell.bld[o] === b)) all = false;
      }
      if (all) set.add(s);
    }
  FRONTS.set(built, set);
  return set;
}

const EDGES = new WeakMap();
function frontEdges(built) {
  let set = EDGES.get(built);
  if (set) return set;
  set = new Set();
  for (const s of fronts(built))
    for (let k = 0; k < s.n; k++) set.add(s.side === 'n' ? s.x + k + ',' + s.y + ',n' : s.x + ',' + (s.y + k) + ',w');
  EDGES.set(built, set);
  return set;
}

export const ShellCut = { fronts, frontEdges };
