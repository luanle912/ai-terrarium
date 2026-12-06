// People by zone, project and door (docs/plans/2026-11-20-island-builder-gd3-plan.md, Task 10): who holds each work
// zone, which free desk a newcomer takes, and the way each one comes in and goes out.
//   colOwners()      by work zone (built.zones' work zones, legacy ZONES' order): the project the document gives it
//                    (this.dept(project).key), else the department most of the people at its desks are in (by a.deskId,
//                    the first to reach the most winning), else null. The document's projects are registered as
//                    departments once per scene, sorted (their colours the same every load). Read every frame (the
//                    floor's tint and words, the partitions): it fills one array kept on the office and allocates
//                    nothing while the scene and the number of people stay the same.
//   freeDeskFor(dk)  a free desk (an index of DESKS) for someone of department dk: in a work zone whose project is dk,
//                    else in one dk holds the most of, else in one nobody holds (or in no zone), else any; -1 none
//                    (they stand and work).
//   nearDeskFor(p)   the desk (an index of DESKS) a sub-agent of p sits at (GĐ5 Q6): the free desk in the zone of p's
//                    desk (a desk in no zone: those in none) nearest it, Manhattan between the seats' cells (ties: the
//                    first in DESKS' order); -1 when p has no desk, the zone none free, or on an island of the world
//                    view (this.hubIsland, Q7: there a sub-agent stands beside its parent as before). Free as for
//                    freeDeskFor (whoever is not gone holds theirs). Asked as a sub-agent comes or a layout is
//                    adopted, never per frame.
//   subSeat(a, p)    sub-agent a joins its parent p in the live feed: its own desk by nearDeskFor (a.subDesk), else
//                    p's (beside it, web/office-goals.js subGoal)
//   entryFor(a)      { tile, pt } where a comes in and goes out: the door of their desk's building with the shortest
//                    route to the seat (built.entries; tile the door's inner cell, where the route starts, pt 0.9 of a
//                    tile outside it); a desk no door reaches: the foot of its building's nearest flight of stairs; no
//                    stairs either: the landing (built.landing, the boat dock, GĐ5 Q2; a scene built elsewhere: the
//                    cell outside DOOR). Someone with no desk: the way in (legacy DOOR), as in GĐ2. Each answer is made
//                    once per scene: nothing allocated per call.
//   exitFor(a)       { tile, pt, door } where a leaves by (GĐ5 Q4): the door nearest by steps to where they stand now
//                    (built.exits, web/build-exits.js; door its index in shell.doors): tile its inner cell when they
//                    are on its building's floor, else its outer cell; pt the door's point (where they step out, and
//                    whose screen column they drop down: web/office-draw-fall.js). No door reached: the dock (door -1,
//                    tile the landing, pt the middle of its sea edge, SEA = BuildLand.DOCK_SEA). An island of the world
//                    view (this.hubIsland, Q7) keeps entryFor. Each answer is made once per scene: nothing allocated
//                    per call.
//   deskIx(a), deskOf(a)  the index of a's desk in the current scene by its id (built.deskIndex, a Map made once per
//                    Built), -1 / null when that desk is not in the scene (taken out of the draft while building);
//                    someone given a desk by hand (no deskId at all: /assets) by a.desk. What the frame draws at a
//                    person's desk reads it so (C15), never DESKS[a.desk], which a draft may have renumbered.
import { DESKS, DOOR, currentScene } from './office-scene.js';
import { memoScene } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';
import { BuildEntries } from './build-entries.js';
import { BuildExits } from './build-exits.js';
import { SEA } from './office-draw-arrive.js';
import { ClaudeOffice, mixin } from './office.js';
import { SceneKeys, deskIdsOf } from './office-rebuilt.js';
import { deskCell } from './desk-at.js';
import { bfs } from './office-util.js';

// What a scene built elsewhere (no Built: a test's copy, a file) lacks, made once from what it kept.
function foreignOf(L, P) {
  const ids = deskIdsOf(L),
    desks = L.DESKS.map((d, i) => ({
      id: ids[i],
      gx: d.gx,
      gy: d.gy,
      zone: d.zone,
      ...(d.f ? { f: 1 } : {}),
      ...(d.r ? { r: d.r } : {}),
    }));
  return {
    shell: P.shell,
    zones: P.zones,
    desks,
    deskIndex: new Map(ids.map((id, i) => [id, i])),
    grid: SceneLayout.gridOf(L),
    entries: BuildEntries.make(P.shell, SceneLayout.gridOf(L), desks),
    landing: L.DOOR.pt.map(Math.floor),
  };
}
// The current scene's zones, desks and ways in, once per scene.
const view = memoScene(() => {
  const s = currentScene(),
    L = s.legacy || s,
    P = SceneLayout.paintOf(s),
    B = P.entries && P.deskIndex && P.desks.length === L.DESKS.length ? P : foreignOf(L, P),
    { shell, zones, desks, grid } = B,
    work = zones.filter(z => z.work).length,
    project = zones.slice(0, work).map(z => z.project ?? null),
    wayIn = { tile: DOOR.tile, pt: DOOR.pt },
    w = B.landing,
    landing = { tile: [...w], pt: [w[0] + 0.5, w[1] + 0.5] };
  const entry = desks.map((d, k) => {
    const e = B.entries[k];
    if (e >= 0) return { tile: shell.doors[e].inner, pt: shell.doors[e].pt };
    const seat = deskCell(d, 0, 1),
      i = grid.idx(seat[0], seat[1]);
    return BuildEntries.foot(shell, i >= 0 ? shell.bld[i] : -1, seat) || landing;
  });
  // the ways out: each door's from inside its building and from outside it (2e, 2e + 1), then the dock's edge
  const nav = SceneLayout.gridOf(L),
    sea = SEA,
    ways = shell.doors.flatMap((d, k) => [
      { tile: d.inner, pt: d.pt, door: k },
      { tile: d.outer, pt: d.pt, door: k },
    ]);
  return {
    desks,
    deskIndex: B.deskIndex,
    nav,
    exits: B.exits && B.grid === nav ? B.exits : BuildExits.make(shell, nav),
    bld: shell.bld,
    doorBld: Int16Array.from(shell.doors, d => d.bld),
    ways,
    dock: { tile: landing.tile, pt: [w[0] + 0.5 + sea[0] / 2, w[1] + 0.5 + sea[1] / 2], door: -1 },
    deskZone: Int16Array.from(desks, d => d.zone),
    work,
    project,
    entry,
    wayIn,
  };
});
// a leaver's walk out of the door first may be at most this much longer than the straight one (FW3 review 1)
const VIA_LONG = 1.25,
  VIA_MORE = 4;
// the zone of each person, by their place in the list: kept and grown, never shrunk
let zoneBuf = new Int16Array(64);

mixin(
  ClaudeOffice,
  class {
    deskIx(a) {
      if (a.deskId === undefined) return DESKS[a.desk] ? a.desk : -1;
      if (a.deskId === null) return -1;
      const k = view().deskIndex.get(a.deskId);
      return k === undefined ? -1 : k;
    }
    deskOf(a) {
      const k = this.deskIx(a);
      return k < 0 ? null : view().desks[k];
    }
    entryFor(a) {
      const V = view(),
        k = this.deskIx(a);
      return k >= 0 && k < V.entry.length ? V.entry[k] : V.wayIn;
    }
    exitFor(a) {
      if (this.hubIsland) return this.entryFor(a);
      // (the cell's corner, as startIx floors it: whole numbers passed, none boxed a call, GĐ5 Task 14)
      const V = view(),
        i = V.nav.startIx(Math.floor(a.x), Math.floor(a.y)),
        e = i >= 0 ? V.exits[i] : -1;
      if (e < 0) return V.dock;
      return V.ways[2 * e + (V.bld[i] === V.doorBld[e] ? 0 : 1)];
    }
    // FW3 B3: the door a leaver on their way to a fate's spot walks out of first, { tile, door }: its outer cell, when
    // their exitAt is that door's inner cell (they stood on its building's floor), the spot is off that building and
    // the door is one people walk through, its inner and outer cells a step apart either way, both stood on (review 1:
    // not a drop door such as the default's EXIT, nor one facing the island's edge); else null (no door: the dock; on
    // the hub; a spot inside, on the way to the door). Nothing allocated: the way out's own object (view().ways).
    fateVia(a) {
      const e = a.exitAt,
        f = a.fateGoal;
      if (this.hubIsland || !e || !f || !(e.door >= 0)) return null;
      const V = view(),
        inner = V.ways[2 * e.door],
        out = V.ways[2 * e.door + 1];
      if (!inner || inner.tile[0] !== e.tile[0] || inner.tile[1] !== e.tile[1]) return null;
      if (!V.nav.canStep(inner.tile, out.tile) || !V.nav.canStep(out.tile, inner.tile)) return null;
      const b = V.doorBld[e.door],
        i = V.nav.idx(f.tile[0], f.tile[1]);
      if (b < 0 || (i >= 0 && V.bld[i] === b)) return null;
      return out;
    }
    // The walk for goal g of a leaver (fateVia): out to the door's outer cell, then on to the spot never stepping back
    // onto the building. The straight walk instead (as before FW3) when either leg finds no way, or the two are much
    // longer than it: more than VIA_LONG x its cells + VIA_MORE (review 1). Cells, as bfs gives them; run only when
    // the goal changes.
    viaPath(from, g) {
      const V = view(),
        v = g.via.tile,
        at = (c, t) => c[0] === t[0] && c[1] === t[1],
        direct = bfs(from, g.tile),
        first = at(from, v) ? [] : bfs(from, v),
        rest = at(v, g.tile) ? [] : bfs(v, g.tile, { bld: V.bld, b: V.doorBld[g.via.door] });
      if ((!first.length && !at(from, v)) || (!rest.length && !at(v, g.tile))) return direct;
      const n = first.length + rest.length;
      if (direct.length && n > direct.length * VIA_LONG + VIA_MORE) return direct;
      return first.concat(rest);
    }
    colOwners() {
      const V = view(),
        n = V.work,
        list = this.agents;
      // the document's projects registered once per scene, sorted: a project's colour (its place in DEPT_PAL) is
      // then the same every load, whichever of the first frame and the first session comes first (Task 10 M1)
      if (this.ownV !== V) {
        this.ownV = V;
        for (const p of [...new Set(V.project.filter(p => p != null))].sort()) this.dept(p);
      }
      let out = this.ownBuf;
      if (!out || out.length !== n) out = this.ownBuf = new Array(n).fill(null);
      if (zoneBuf.length < list.length) zoneBuf = new Int16Array(list.length * 2);
      const zs = zoneBuf;
      for (let i = 0; i < list.length; i++) {
        const a = list[i],
          k = a.gone || a.leaving ? -1 : this.deskIx(a);
        zs[i] = k >= 0 ? V.deskZone[k] : -1;
      }
      for (let z = 0; z < n; z++) {
        if (V.project[z] != null) {
          out[z] = this.dept(V.project[z]).key;
          continue;
        }
        // the department most of the zone's people are in, the first to reach the most winning (as a count by
        // department in the order first met would)
        let best = null,
          most = 0;
        for (let i = 0; i < list.length; i++) {
          if (zs[i] !== z) continue;
          const dk = list[i].dept;
          let c = 0;
          for (let j = 0; j < list.length; j++) if (zs[j] === z && list[j].dept === dk) c++;
          if (c > most) (most = c), (best = dk);
        }
        out[z] = best;
      }
      return out;
    }
    // the project the document gives work zone z, or null
    zoneProject(z) {
      const V = view();
      return z >= 0 && z < V.work ? V.project[z] : null;
    }
    nearDeskFor(p) {
      if (this.hubIsland || !p) return -1;
      const V = view(),
        k0 = this.deskIx(p);
      if (k0 < 0) return -1;
      const n = V.desks.length,
        used = new Uint8Array(n),
        z = V.deskZone[k0],
        o = V.desks[k0];
      for (const a of this.agents) {
        const k = a.gone ? -1 : this.deskIx(a);
        if (k >= 0) used[k] = 1;
      }
      let best = -1,
        least = Infinity;
      for (let k = 0; k < n; k++) {
        if (used[k] || V.deskZone[k] !== z) continue;
        const far = Math.abs(V.desks[k].gx - o.gx) + Math.abs(V.desks[k].gy - o.gy);
        if (far < least) (best = k), (least = far);
      }
      return best;
    }
    // A sub-agent a joins its parent p (addAgent; the live feed once it finds p, or p's desk changed): the desk
    // nearest p's for its own (a.subDesk), else p's, beside it (subGoal) as before; its own desk until now counts as
    // free meanwhile. Whoever's desk changes walks again; whoever has a desk lets go of a place to stand.
    subSeat(a, p) {
      const was = a.desk;
      a.desk = -1;
      a.deskId = null;
      const k = this.nearDeskFor(p);
      a.subDesk = k >= 0;
      a.desk = k >= 0 ? k : p.desk;
      a.deskId = k >= 0 ? SceneKeys.deskId(k) : (p.deskId ?? null);
      if (a.desk === was) return;
      if (a.desk >= 0 && this.standLeave) this.standLeave(a);
      a.goalKey = null;
    }
    freeDeskFor(dk) {
      const V = view(),
        n = V.desks.length,
        used = new Uint8Array(n),
        own = this.colOwners();
      for (const a of this.agents) {
        const k = a.gone ? -1 : this.deskIx(a);
        if (k >= 0) used[k] = 1;
      }
      // a zone's holder; a desk in no zone counts as in one nobody holds
      const holder = k => (V.deskZone[k] >= 0 && V.deskZone[k] < own.length ? own[V.deskZone[k]] : null);
      const first = ok => {
        for (let k = 0; k < n; k++) if (!used[k] && ok(k)) return k;
        return -1;
      };
      let k = first(k => V.deskZone[k] >= 0 && V.project[V.deskZone[k]] === dk);
      if (k < 0) k = first(k => holder(k) === dk);
      if (k < 0) k = first(k => holder(k) == null);
      if (k < 0) k = first(() => true);
      return k;
    }
  },
);
