// What people hold across layouts (docs/plans/2026-11-20-island-builder-gd2-plan.md, Task 5): a desk by its item's
// id (a.deskId; a.desk, its index into DESKS, is worked out again on each adopt), an idle spot by its key (a.spotKey,
// 'pantry.fridge#0'; a.idleSpot the same), and, with no desk, a place to stand and work by its cell (a.standAt,
// 'x,y', one of the scene's places.stand, web/build-stand.js: a scene with the event on has fewer, the big tree's
// cells taken, and is adopted without layoutAdopted). A layout that moves or removes desks and spots sends nobody away.
//   layoutAdopted()        a new layout was adopted (web/layout-sync.js): settles everyone on it (below)
//   standGoal(a, near)     where someone with no desk stands: the first free place, or the free one nearest `near`'s
//                          (a sub-agent beside its standing parent)
//   SceneKeys.deskId(i), SceneKeys.spotKey(i)   the current scene's desk id and idle spot key at an index
// (An event switched on or off adopts a build of the same document, its spots after the others, without calling
// layoutAdopted: web/office-goals.js lets go of an index past the end.)
import { DESKS, currentScene } from './office-scene.js';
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
  const stand = SceneLayout.standOf(s);
  return {
    desks,
    spots,
    stand,
    standAt: new Map(stand.map((p, i) => [p.tile[0] + ',' + p.tile[1], i])),
    desk: new Map(desks.map((id, i) => [id, i])),
    spot: new Map(spots.map((k, i) => [k, i])),
  };
});
export const SceneKeys = {
  deskId: i => keys().desks[i] ?? null,
  spotKey: i => (i == null ? null : (keys().spots[i] ?? null)),
};

// The scene adopted before the current one: what a layout change is measured against.
let before = null;
SceneHooks.onBuilt(prev => (before = prev));

// Whether a person may stand on cell (x, y) of a scene L, as the walking grid says (BuildGrid.nav's stand).
const walker = L => (x, y) => {
  const k = x + ',' + y;
  if (x >= 0 && y >= 0 && x < L.W && y < L.H) return !L.BLOCK.has(k);
  return L.WC.floorSet.has(k) ? L.WC_WALK.has(k) : L.LAWN_WALK.has(k);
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
    // Someone with no desk: their place to stand and work, held by its cell (a.standAt) while the scene still has it
    // and nobody before them in the list holds it; else the free one nearest the cell they had (or `near`'s, a
    // standing parent's, for a sub-agent), the first free one for someone new. With no place at all: where they stand.
    standGoal(a, near = null) {
      const K = keys(),
        list = K.stand;
      // whether someone else has cell k: the first in the list who holds it keeps it
      const held = k => {
        for (const o of this.agents) if (o.standAt === k && !o.gone && !o.leaving) return o !== a;
        return false;
      };
      let i = a.standAt != null ? K.standAt.get(a.standAt) : undefined;
      if (i === undefined || held(a.standAt)) {
        const from = near && near.standAt != null ? near.standAt : a.standAt,
          c = from != null ? from.split(',').map(Number) : null;
        let best = Infinity;
        i = undefined;
        for (let j = 0; j < list.length; j++) {
          const t = list[j].tile;
          if (held(t[0] + ',' + t[1])) continue;
          const far = c ? Math.hypot(t[0] - c[0], t[1] - c[1]) : 0;
          if (far < best) [best, i] = [far, j];
          if (!c) break;
        }
        a.standAt = i === undefined ? null : list[i].tile[0] + ',' + list[i].tile[1];
      }
      if (i === undefined) return { key: 'stand', tile: [fl(a.x), fl(a.y)], pt: [a.x, a.y] };
      // the goal and its key kept on the person (a.standKey, a.standGoal) and made again only when the place changes:
      // read every frame, it makes no string (C17)
      const s = list[i],
        g = a.standGoal;
      if (!g || g.tile !== s.tile || g.pt !== s.pt) {
        a.standKey = 'stand:' + a.standAt;
        a.standGoal = { key: a.standKey, tile: s.tile, pt: s.pt };
      }
      return a.standGoal;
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
        if (!a.parent) a.desk = a.deskId != null ? (K.desk.get(a.deskId) ?? -1) : -1;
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
      for (const a of live) {
        if (a.leaving && !a.parent && a.desk < 0) a.deskId = null;
        if (!a.parent) continue;
        const p = this.byId(a.parent);
        a.desk = p ? p.desk : -1;
        a.deskId = p ? p.deskId : null;
      }
      for (const a of live) if (a.desk >= 0) a.standAt = null;
      const cells = prev ? changedCells(prev, cur) : null,
        sent = [];
      for (const a of live) {
        const d = DESKS[a.desk];
        if ((a.seated || a.sleeping) && d && !moved.has(a)) {
          [a.x, a.y] = a.sleeping ? [d.gx + 0.75, d.gy + 0.62] : [d.gx + 1, d.gy + 1.45];
          continue;
        }
        if (a.seated || a.sleeping) Object.assign(a, { seated: false, sleeping: false, goalKey: null, path: [] });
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
        // the first document: a sub-agent standing beside its parent's desk stands beside the new one at once
        if (fresh && a.parent && !a.path.length && a.goalKey.startsWith('sub') && g.key.startsWith('sub')) {
          [a.x, a.y] = g.pt;
          a.goalKey = g.key;
          continue;
        }
        if (Math.abs(end[0] - g.pt[0]) <= 1e-6 && Math.abs(end[1] - g.pt[1]) <= 1e-6) a.goalKey = g.key;
        else {
          a.goalKey = null;
          if (!a.path.length) offSpot(a);
        }
      }
      // the animals: as many dogs and bears as the island asks for, each dog by its kennel (office-critters-sync.js)
      if (this.syncCritters) this.syncCritters();
    }
  },
);
