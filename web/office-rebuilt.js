// What people hold across layouts (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 5): a desk by its item's
// id (a.deskId; a.desk, its index into DESKS, is worked out again on each adopt), an idle spot by its key (a.spotKey,
// 'pantry.fridge#0'; a.idleSpot the same), and, with no desk, a place to stand and work by its cell (a.standAt,
// 'x,y', one of the scene's places.stand, web/build-stand.js: a scene with the event on has fewer, the big tree's
// cells taken, and is adopted without layoutAdopted). A layout that moves or removes desks and spots sends nobody away.
//   layoutAdopted()        a new layout was adopted (web/layout-sync.js): settles everyone on it (below)
//   standGoal(a, near)     where someone with no desk stands: a place in a group (GĐ5 Q5, standPick), held in
//                          this.standHeld (standTable); `near` a sub-agent's standing parent
//   standLeave(a)          whoever leaves lets go of their place (web/office-agents.js leave)
//   SceneKeys.deskId(i), SceneKeys.spotKey(i)   the current scene's desk id and idle spot key at an index
// (An event switched on or off adopts a build of the same document, its spots after the others, without calling
// layoutAdopted: web/office-goals.js lets go of an index past the end.)
import { DESKS, currentScene } from './office-scene.js';
import { deskPt, deskRot } from './desk-at.js';
import { Rot } from './rot.js';
import { SceneHooks, memoScene } from './scene-hooks.js';
import { SceneLayout } from './scene-layout.js';
import { LookChange } from './look-change.js';
import { ClaudeOffice, mixin } from './office.js';

const fl = Math.floor;
const legacyOf = s => (s && (s.legacy || s)) || null;
// Each desk's item id in DESKS' order; a scene from elsewhere with no items: 'desk.' and its number.
export function deskIdsOf(L) {
  const desks = L.DESKS || [],
    ids = (L.items || []).filter(p => p.def && p.def.limit === 'desk').map(p => p.it.id);
  return ids.length === desks.length ? ids : desks.map((_, i) => 'desk.' + i);
}
const spotKeysOf = L => (L.IDLE_SPOTS || []).map((_, i) => (L.spotKeys && L.spotKeys[i]) || 'spot#' + i);

// The current scene's ids, keys and places to stand, once per scene.
const keys = memoScene(() => {
  const s = currentScene(),
    L = legacyOf(s),
    desks = deskIdsOf(L),
    spots = spotKeysOf(L);
  const stand = SceneLayout.standOf(s),
    { groups, spots: at } = SceneLayout.groupsOf(s),
    cells = stand.map(p => p.tile[0] + ',' + p.tile[1]);
  // each place's goal, made once per scene: in its group (0.2 in, facing as its half of the group does, GĐ5 Q5), and
  // the hub's (Q7: at the cell's middle, no group)
  const goal = (p, i, pt, spot) => Object.freeze({ key: 'stand:' + cells[i], tile: p.tile, pt, spot });
  return {
    desks,
    spots,
    stand,
    groups,
    group: at.group,
    cells,
    goals: stand.map((p, i) => goal(p, i, at.pt[i], at.front[i] ? FACE_FRONT : FACE_IN)),
    plain: stand.map((p, i) => goal(p, i, p.pt, undefined)),
    standAt: new Map(cells.map((k, i) => [k, i])),
    desk: new Map(desks.map((id, i) => [id, i])),
    spot: new Map(spots.map((k, i) => [k, i])),
  };
});
// How someone at a place of a group faces once there (web/office-agents.js updateAgent: g.spot.front; no act).
const FACE_FRONT = Object.freeze({ front: true, act: null }),
  FACE_IN = Object.freeze({ front: false, act: null });
export const SceneKeys = {
  deskId: i => keys().desks[i] ?? null,
  spotKey: i => (i == null ? null : (keys().spots[i] ?? null)),
};

// The scene adopted before the current one: what a layout change is measured against.
let before = null;
SceneHooks.onBuilt(prev => (before = prev));

// Whether a person may stand on cell (x, y) of a scene L, as the walking grid says (BuildGrid.nav's stand): a floor
// cell of its shell (wherever its floors are: not the box W x H from the origin, GĐ5 FW1 M3) off BLOCK, the restroom's
// floor on WC_WALK, else the lawn walked.
export const walker = L => {
  const { level } = SceneLayout.shellOf(L),
    { idx } = SceneLayout.gridOf(L);
  return (x, y) => {
    const k = x + ',' + y,
      i = idx(x, y);
    if (i >= 0 && level[i] >= 0) return !L.BLOCK.has(k);
    return L.WC.floorSet.has(k) ? L.WC_WALK.has(k) : L.LAWN_WALK.has(k);
  };
};
// The cells whose walking changed from scene A to B, and those of them nobody may stand on now.
function changedCells(A, B) {
  const a = walker(A),
    b = walker(B),
    p = A.ISLAND.bounds,
    q = B.ISLAND.bounds,
    changed = new Set(),
    lost = new Set();
  for (let y = Math.min(p.minY, q.minY); y < Math.max(p.maxY, q.maxY); y++)
    for (let x = Math.min(p.minX, q.minX); x < Math.max(p.maxX, q.maxX); x++) {
      const was = a(x, y),
        is = b(x, y);
      if (was === is) continue;
      changed.add(x + ',' + y);
      if (!is) lost.add(x + ',' + y);
    }
  return { changed, lost };
}
// The middle of the cell nearest (x, y) a person may stand on in scene L (EventLandmark.shoo sends a dog so).
function nearestCell(L, x, y) {
  const ok = walker(L),
    { minX, maxX, minY, maxY } = L.ISLAND.bounds;
  let best = null,
    near = Infinity;
  for (let cy = minY; cy < maxY; cy++)
    for (let cx = minX; cx < maxX; cx++) {
      const far = Math.hypot(cx + 0.5 - x, cy + 0.5 - y);
      if (far < near && ok(cx, cy)) [best, near] = [[cx + 0.5, cy + 0.5], far];
    }
  return best;
}

// A free desk for someone who lost theirs or stood: one in a zone the document gives their project (GĐ3 Task 15: a
// zone's number is the old scene's, so a new layout's zones are another numbering), else one in the zone theirs was
// in, else by the usual rule (freeDeskFor: their department's zone, a zone nobody holds, any); -1 for none.
function deskAgain(o, a, zone) {
  const used = new Set(o.agents.filter(x => !x.gone).map(x => x.desk)),
    mine = o.freeDeskFor(a.dept);
  if (mine >= 0 && o.zoneProject(DESKS[mine].zone) === a.dept) return mine;
  if (zone != null && zone >= 0)
    for (let i = 0; i < DESKS.length; i++) if (!used.has(i) && DESKS[i].zone === zone) return i;
  return o.freeDeskFor(a.dept);
}
// Lets go of what someone was doing at a spot (its prop, the stool, the stall).
const offSpot = a => Object.assign(a, { actNow: null, wcIn: false, wcT: 0, stool: false });

mixin(
  ClaudeOffice,
  class {
    // Someone with no desk: their place to stand and work (GĐ5 Q5). this.standHeld[i] is the id of whoever holds
    // place i (0: nobody), made again from everyone's a.standAt only when the scene changes (standTable). Held, it is
    // their goal as it was (a.standGoal, one frozen object per place and scene): nothing is allocated. Otherwise the
    // place of their cell, if the scene still has it and nobody holds it; else one by the groups' rules (standPick);
    // the hub's islands (Q7) the first free place, at its middle, in no group. With no place at all: where they stand.
    standGoal(a, near = null) {
      const K = keys();
      if (this.standFor !== K) this.standTable(K);
      const held = this.standHeld,
        i = a.standIx;
      if (i >= 0 && held[i] === a.id) return a.standGoal;
      // (one who spilt, FW3 B4: their cell kept until a place comes free)
      const sp = this.standSpilt;
      if (a.spillAt >= 0 && sp.get(a.spillAt) === a.id && a.spillSeen === this.standFrees) return a.standGoal;
      let j = a.standAt != null ? (K.standAt.get(a.standAt) ?? -1) : -1;
      if (j >= 0 && !this.standFree(j, a)) j = -1;
      if (j < 0) j = this.standPick(K, a, near);
      if (j < 0) {
        a.standIx = -1;
        a.standAt = null;
        return this.standSpill(K, a);
      }
      this.standUnspill(a);
      held[j] = a.id;
      a.standIx = j;
      this.standSet(a, K, j);
      return a.standGoal;
    }
    // The group a's bubble speaks for (FW3 B4, web/office-render.js: one bubble a group): the index of their group to
    // stand in while they stand at work at their place (standsAtWork), else -1 (at a desk, on the way, one who spilt).
    standGroupOf(a) {
      const i = a.standIx;
      if (!(i >= 0) || this.standFor !== keys() || this.standHeld[i] !== a.id || !this.standsAtWork(a)) return -1;
      return this.standFor.group[i];
    }
    // Whoever holds place j as they go (leave, below) or take a desk lets go of it.
    standLeave(a) {
      const i = a.standIx;
      if (i >= 0 && this.standHeld && this.standHeld[i] === a.id) {
        this.standHeld[i] = 0;
        this.standFrees = (this.standFrees || 0) + 1;
      }
      a.standIx = -1;
      this.standUnspill(a);
    }
    // FW3 B4: no place free for a: the first cell of the scene's spare ones (SceneLayout.spareOf: nearest the places
    // first) nobody standing holds, one a cell, its goal made once per scene and cell (K.spill); held in
    // this.standSpilt (cell's index in the list -> id) until a place comes free (this.standFrees moves on: standLeave,
    // standTable), when they look again. None at all: where they stand, as before.
    standSpill(K, a) {
      const sp = this.standSpilt;
      if (!(a.spillAt >= 0 && sp.get(a.spillAt) === a.id)) {
        this.standUnspill(a);
        const list = K.spare || (K.spare = SceneLayout.spareOf(currentScene()));
        let k = -1;
        for (let n = 0; n < list.length; n++) {
          const id = sp.get(n),
            o = id ? this.byId(id) : null;
          if (o && !o.gone && !o.leaving && o.spillAt === n) continue;
          k = n;
          break;
        }
        if (k < 0) return { key: 'stand', tile: [fl(a.x), fl(a.y)], pt: [a.x, a.y] };
        sp.set(k, a.id);
        a.spillAt = k;
        const c = list[k],
          goals = K.spill || (K.spill = new Map());
        if (!goals.has(k))
          goals.set(k, Object.freeze({ key: 'stand@' + c[0] + ',' + c[1], tile: c, pt: [c[0] + 0.5, c[1] + 0.5] }));
        a.standGoal = goals.get(k);
        a.standKey = a.standGoal.key;
      }
      a.spillSeen = this.standFrees || 0;
      return a.standGoal;
    }
    standUnspill(a) {
      if (a.spillAt >= 0 && this.standSpilt && this.standSpilt.get(a.spillAt) === a.id)
        this.standSpilt.delete(a.spillAt);
      a.spillAt = -1;
    }
    // The table for scene K: everyone standing keeps the place of their cell while K has it and nobody before them in
    // the list holds it (they find another at their next standGoal). Its store is kept while it is large enough.
    standTable(K) {
      const n = K.stand.length;
      if (!this.standHeld || this.standHeld.length < n) this.standHeld = new Int32Array(Math.max(n, 64));
      const held = this.standHeld;
      held.fill(0);
      this.standFor = K;
      // (those who spilt look again in the new scene: FW3 B4)
      this.standSpilt = new Map();
      this.standFrees = (this.standFrees || 0) + 1;
      for (const a of this.agents) {
        const j = a.standAt != null && !a.gone && !a.leaving ? (K.standAt.get(a.standAt) ?? -1) : -1;
        if (j >= 0 && !held[j]) {
          held[j] = a.id;
          a.standIx = j;
          this.standSet(a, K, j);
        } else a.standIx = -1;
        a.spillAt = -1;
      }
    }
    // a's place is j of scene K: its cell, key and goal (strings and goals made once per scene, none here)
    standSet(a, K, j) {
      a.standAt = K.cells[j];
      // (its cell as numbers too: the nearest place to it is found without parsing a.standAt, standNearest)
      a.standX = K.stand[j].tile[0];
      a.standY = K.stand[j].tile[1];
      const g = this.hubIsland ? K.plain[j] : K.goals[j];
      if (a.standKey !== g.key) a.standKey = g.key;
      a.standGoal = g;
    }
    // Whether place j is free for a: nobody holds it, a does, or its holder no longer stands there (gone, leaving or
    // holding another place); a stale hold is let go of.
    standFree(j, a) {
      const id = this.standHeld[j];
      if (!id || id === a.id) return true;
      const o = this.byId(id);
      if (o && !o.gone && !o.leaving && o.standIx === j) return false;
      this.standHeld[j] = 0;
      return true;
    }
    // A free place for a by the groups' rules (GĐ5 Q5), -1 for none: (a) a sub-agent in its standing parent's group
    // (`near`, else its parent), that full the free place nearest its parent's; (b) a group with someone of a's
    // project and room; (c) a group of 1–3 with room; (d) the first empty group. Within a group its first free place.
    // The hub: nearest a standing parent's, or their own lost cell, else the first free. Only when someone takes a
    // place (they come, a place went), never per frame.
    standPick(K, a, near) {
      const n = K.stand.length;
      // the hub (Q7, as before GĐ5): the free place nearest the standing parent's cell (`near`), else nearest the
      // cell they had (one they lost), else the first free one
      if (this.hubIsland) {
        if (near && near.standAt != null && near.standX != null)
          return this.standNearest(K, a, near.standX, near.standY);
        if (a.standAt != null && a.standX != null) return this.standNearest(K, a, a.standX, a.standY);
        for (let j = 0; j < n; j++) if (this.standFree(j, a)) return j;
        return -1;
      }
      return this.standPickGroup(K, a, near);
    }
    // (standPick's rules a–d, apart: their closures would make standPick itself allocate on the hub's path)
    standPickGroup(K, a, near) {
      const G = K.groups,
        free = g => {
          for (const j of g.at) if (j >= 0 && this.standFree(j, a)) return j;
          return -1;
        },
        count = g => {
          let c = 0;
          for (const j of g.at) if (j >= 0 && !this.standFree(j, a)) c++;
          return c;
        };
      const p = near || (a.parent != null ? this.byId(a.parent) : null);
      if (p && p.standIx >= 0 && this.standHeld[p.standIx] === p.id) {
        const j = free(G[K.group[p.standIx]]);
        if (j >= 0) return j;
        // its parent's group full: the free place nearest its parent's, beside it (as before GĐ5)
        return this.standNearest(K, a, p.standX, p.standY);
      }
      for (const g of G) {
        if (free(g) < 0) continue;
        for (const j of g.at) {
          const o = j >= 0 && !this.standFree(j, a) ? this.byId(this.standHeld[j]) : null;
          if (o && o.dept === a.dept) return free(g);
        }
      }
      for (const g of G) {
        const c = count(g);
        if (c >= 1 && c <= 3 && free(g) >= 0) return free(g);
      }
      for (const g of G) if (!count(g) && free(g) >= 0) return free(g);
      return -1;
    }
    // The free place nearest cell (x, y) for a (ties: the first in the list), -1 for none. Nothing allocated.
    standNearest(K, a, x, y) {
      const list = K.stand;
      let best = -1,
        least = Infinity;
      for (let i = 0; i < list.length; i++) {
        const t = list[i].tile,
          far = Math.hypot(t[0] - x, t[1] - y);
        if (far < least && this.standFree(i, a)) {
          best = i;
          least = far;
        }
      }
      return best;
    }
    // A new layout was adopted (web/layout-sync.js). Nobody is sent away:
    //   desks   each owner keeps the desk of their a.deskId wherever it now stands; one whose desk is gone takes a free
    //           desk in the zone it was in, else by the usual rule, else stands and works (standGoal); those who stood
    //           take a free desk too, after them. One whose kept desk is outside every zone the document gives their
    //           project takes a free desk in a zone of their own project, if there is one (GĐ3 Task 15; G3: a zone
    //           given a project at Done pulls them in). A sub-agent goes with its parent. The page's first document
    //           (host.layoutSync.fresh, US-39): nobody keeps a desk; each takes one by freeDeskFor as they came, and
    //           whoever sat (a sub-agent beside its parent) is put at the new desk at once, no walk. Whoever sits or
    //           sleeps at a desk kept is put where it now stands; one whose desk changed gets up and walks to the new
    //           one.
    //   spots   kept by key (a.spotKey); whoever was at a spot that is gone lets go of it and, not all in the same
    //           frame (LookChange.stagger, a.hold seconds), goes on to another; one on the way picks again at once.
    //   cells   someone on a cell nobody may stand on now is put on the nearest one; a walk across a cell whose walking
    //           changed (LookChange.crosses), or to a goal that moved, is worked out again.
    //   places  to stand are held by cell: whoever stands keeps theirs while the new scene has it (standGoal); whoever
    //           has a desk again lets go of it.
    layoutAdopted() {
      const K = keys(),
        cur = legacyOf(currentScene()),
        prev = before && legacyOf(before) !== cur ? legacyOf(before) : null;
      const zoneWas = new Map(),
        idsWas = prev ? deskIdsOf(prev) : [];
      if (prev) idsWas.forEach((id, i) => zoneWas.set(id, prev.DESKS[i].zone));
      const live = this.agents.filter(a => !a.gone),
        moved = new Set();
      // the page's first document (US-39): whoever came before it was seated on the default, a scene that was never
      // the user's; everyone gets a desk again by the zone rules (freeDeskFor, in the list's order, as they came)
      const sync = this.layoutSync,
        fresh = !!(sync && sync.fresh);
      if (sync) sync.fresh = false;
      for (const a of live) {
        if (a.deskId === undefined) a.deskId = idsWas[a.desk] ?? null; // (set by hand, by index)
        // (a sub-agent too: it copies its parent's desk below, and its old id must not count as taken meanwhile)
        if (fresh) a.deskId = null;
        if (!a.parent || a.subDesk) a.desk = a.deskId != null ? (K.desk.get(a.deskId) ?? -1) : -1;
      }
      if (fresh)
        for (const a of live) {
          if (a.parent || a.leaving) continue;
          a.desk = this.freeDeskFor(a.dept);
          a.deskId = a.desk >= 0 ? K.desks[a.desk] : null;
        }
      const owner = a => !a.parent && !a.leaving && a.desk < 0,
        lost = live.filter(a => owner(a) && a.deskId != null),
        stood = live.filter(a => owner(a) && a.deskId == null);
      for (const a of [...lost, ...stood]) {
        const i = deskAgain(this, a, zoneWas.get(a.deskId));
        if (a.deskId != null || i >= 0) moved.add(a);
        a.desk = i;
        a.deskId = i >= 0 ? K.desks[i] : null;
      }
      // someone whose kept desk stands outside every zone the document gives their project (in another project's,
      // or one given none: G3, a zone given their project at Done) moves to a free desk in a zone of their own
      // project, when there is one (else they stay: nobody is shuffled for nothing)
      for (const a of live) {
        if (fresh || a.parent || a.leaving || a.desk < 0 || moved.has(a)) continue;
        if (this.zoneProject(DESKS[a.desk].zone) === a.dept) continue;
        const i = this.freeDeskFor(a.dept);
        if (i < 0 || this.zoneProject(DESKS[i].zone) !== a.dept) continue;
        a.desk = i;
        a.deskId = K.desks[i];
        moved.add(a);
      }
      // a sub-agent: its own desk kept by its id; none (lost, or never had one): the free desk nearest its parent's
      // in the zone, else its parent's, beside it (GĐ5 Q6; the first document: by the same rule, after the parents)
      for (const a of live) {
        if (a.leaving && !a.parent && a.desk < 0) a.deskId = null;
        if (!a.parent) continue;
        const p = this.byId(a.parent);
        if (a.subDesk && a.desk >= 0) continue;
        const k = p && !a.leaving ? this.nearDeskFor(p) : -1,
          had = a.subDesk;
        a.subDesk = k >= 0;
        a.desk = k >= 0 ? k : p ? p.desk : -1;
        a.deskId = k >= 0 ? K.desks[k] : p ? p.deskId : null;
        // (one seated at a desk taken away gets up and walks to the new one; the first document seats it at once)
        if (had && !fresh) moved.add(a);
      }
      for (const a of live) if (a.desk >= 0) a.standAt = null;
      // places to stand: held again by cell in the new scene (whoever sits now lets go of theirs)
      this.standTable(K);
      const cells = prev ? changedCells(prev, cur) : null,
        sent = [];
      for (const a of live) {
        const d = DESKS[a.desk];
        if ((a.seated || a.sleeping) && d && !moved.has(a)) {
          [a.x, a.y] = a.sleeping ? deskPt(d, 0.75, 0.62) : deskPt(d, 1, 1.45);
          a.seatFront = a.seated && Rot.isBack(deskRot(d), 'sw');
          a.mir = false;
          continue;
        }
        if (a.seated || a.sleeping)
          Object.assign(a, { seated: false, seatFront: false, sleeping: false, goalKey: null, path: [] });
        if (a.spotKey != null || a.idleSpot != null) {
          const j = a.spotKey != null ? K.spot.get(a.spotKey) : undefined;
          if (j != null) a.idleSpot = j;
          else {
            const there = !!a.actNow && !a.path.length;
            Object.assign(offSpot(a), { idleSpot: null, spotKey: null, goalKey: there ? 'hold' : null, path: [] });
            if (there) sent.push(a);
          }
        }
        if (cells && cells.lost.has(fl(a.x) + ',' + fl(a.y))) {
          const c = nearestCell(cur, a.x, a.y);
          if (c) [a.x, a.y] = c;
          Object.assign(offSpot(a), { goalKey: null, path: [], moving: false });
        }
        if (cells && a.path.length && LookChange.crosses(a.path, cells.changed)) a.goalKey = null;
      }
      LookChange.stagger(sent.length, Math.random).forEach((s, i) => (sent[i].hold = s));
      // whoever is on the way out goes by the door nearest to them in the new scene (exitFor)
      for (const a of live) if (a.leaving && a.exitAt) a.exitAt = this.exitFor(a);
      // a goal that moved (a desk, a spot, a place to stand, a parent's desk) is walked to again; one still where it
      // was only takes its new name (a spot's number is in it), so nobody at it starts over
      for (const a of live) {
        if (a.seated || a.sleeping || a.goalKey == null || a.goalKey === 'hold') continue;
        const g = this.goalFor(a),
          end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
        // the first document: a sub-agent standing beside its parent's desk stands beside the new one at once (or
        // sits at a desk of its own at once, GĐ5 Q6)
        if (fresh && a.parent && !a.path.length && a.goalKey.startsWith('sub')) {
          if (g.key.startsWith('sub') || g.key === 'seat') {
            [a.x, a.y] = g.pt;
            a.goalKey = g.key;
            a.seated = g.key === 'seat';
            a.seatFront = g.key === 'seat' && !!g.seatFront;
            continue;
          }
        }
        if (Math.abs(end[0] - g.pt[0]) <= 1e-6 && Math.abs(end[1] - g.pt[1]) <= 1e-6) a.goalKey = g.key;
        else {
          a.goalKey = null;
          if (!a.path.length) offSpot(a);
        }
      }
      // the animals: as many dogs and bears as the island asks for, each dog by its kennel (office-critters-sync.js)
      if (this.critterScene) this.critterScene();
    }
  },
);
