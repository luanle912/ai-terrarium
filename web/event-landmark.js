// The Christmas event's landmark as logic (no DOM, no canvas; tests/event-landmark.test.mjs): Notre-Dame of Saigon on
// the back lawn while the event is on. Where it stands, its massing (the art is drawn from the same boxes), and the
// lawn cells it takes from people and dogs, given back in their old order when the event ends.
import { IslandScenery } from './island-scenery.js';

const key = (x, y) => x + ',' + y,
  fl = Math.floor;
const frozen = o => {
  for (const v of Object.values(o)) if (typeof v === 'object') Object.freeze(v);
  return Object.freeze(o);
};

// The footprint is tiles x..x+w-1 by y..y+h-1, the facade on its +y face. `at` is the tile the sprite hangs on and `z`
// its depth among the scene's sorted sprites; `lady` and `ladyZ` the same for the statue's bed in the forecourt.
const SITE = frozen({ x: 19, y: -11, w: 4, h: 4, at: [22, -8], z: 12, lady: [20.5, -6], ladyZ: 15.5 });
// Boxes [i0, i1, j0, j1, h]: tiles in the local frame i = x - SITE.x, j = y - SITE.y, and px up. In order: the nave's
// walls to the eave, the left tower, the right tower, the bay between them.
const MASS = frozen([
  [0.375, 3.625, 0.375, 3, 22],
  [0.25, 1.25, 3, 4, 48],
  [2.75, 3.75, 3, 4, 48],
  [1.25, 2.75, 3, 3.875, 33],
]);

const FOOT = [];
for (let x = SITE.x; x < SITE.x + SITE.w; x++) for (let y = SITE.y; y < SITE.y + SITE.h; y++) FOOT.push(key(x, y));
const BED = ['20,-6', '21,-6'],
  // a dog here, or stepping in, is drawn before the walls, apart from the sorted sprites: the bed would paint over it
  BEFORE_BED = ['20,-5', '21,-5', '22,-5'],
  // behind the building, where 6 px of a dog or fewer would show: measured on the painted sprite against the dogs'
  // own, in every pose they hold (tests/event-landmark.test.mjs)
  SHADE = ['16,-11', '17,-11', '18,-11', '17,-10', '18,-10', '18,-9', '18,-12', '19,-12', '20,-12'];
// What people may not walk over while it stands, and what the dogs may not.
const WALK_OFF = new Set([...FOOT, ...BED]),
  ROAM_OFF = new Set([...WALK_OFF, ...BEFORE_BED, ...SHADE]);

// The church as an item (GĐ3 Task 12: block.church stands where its document puts it, all year): its anchor is its
// item's cell, SITE's own (x, y) for the default's. siteAt(x, y) is SITE moved there; walkOff(r) and roamOff(r) are
// WALK_OFF and ROAM_OFF moved with it (r: the item or a site, its x, y): the dogs keep off its forecourt and the shade
// behind it wherever it stands (C9). Each made once per anchor and kept, so a scene's site is one object (the frame
// hosts the lights on it) and a build reads its sets without making them (SITE, WALK_OFF, ROAM_OFF at SITE's).
const SITES = new Map([[key(SITE.x, SITE.y), { site: SITE, walk: WALK_OFF, roam: ROAM_OFF }]]);
const moved = (set, dx, dy) =>
  new Set(
    [...set].map(k => {
      const c = k.indexOf(',');
      return key(+k.slice(0, c) + dx, +k.slice(c + 1) + dy);
    }),
  );
function at(x, y) {
  const k = key(x, y);
  let o = SITES.get(k);
  if (!o) {
    const dx = x - SITE.x,
      dy = y - SITE.y;
    const site = frozen({
      ...{ x, y, w: SITE.w, h: SITE.h, at: [SITE.at[0] + dx, SITE.at[1] + dy], z: SITE.z + dx + dy },
      ...{ lady: [SITE.lady[0] + dx, SITE.lady[1] + dy], ladyZ: SITE.ladyZ + dx + dy },
    });
    o = { site, walk: moved(WALK_OFF, dx, dy), roam: moved(ROAM_OFF, dx, dy) };
    SITES.set(k, o);
  }
  return o;
}
const siteAt = (x, y) => at(x, y).site,
  walkOff = r => at(r.x, r.y).walk,
  roamOff = r => at(r.x, r.y).roam;

// SITE when the island has an office (block) and every cell the landmark takes is free lawn, else null: an island of
// another shape gets no landmark rather than one standing in a lake. The site lies behind the office (y < 0), so the
// office itself never covers it.
function site(island, block) {
  if (!island || !block) return null;
  // (the lakes and the mountains with their pools: the island's lists, web/island-scenery.js)
  const { cells, paths, decor = [], lamps = [], spots = [], rest } = island,
    { lakes, mountains } = IslandScenery.of(island),
    taken = new Set([...decor, ...lamps, ...(rest ? [rest.bench, rest.fish] : [])].map(d => d && key(d.x, d.y))),
    sets = [paths && paths.cells, ...lakes.map(l => l.cells), ...mountains.flatMap(m => [m.cells, m.pool.cells])];
  for (const k of WALK_OFF) {
    const [x, y] = k.split(',').map(Number);
    if (!cells.has(k) || taken.has(k) || sets.some(s => s && s.has(k))) return null;
    if (spots.some(s => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h)) return null;
  }
  return SITE;
}

// The cells the event's start shoos the dogs off (shoo's roam): the scene's church's (land.off); with none, the
// default's site (ROAM_OFF) on a scene not the user's own, and nothing on the user's own island, where no church
// stands (GĐ5 FW1 L4: a dog there froze and jumped off the default cathedral's ground).
const offOf = (land, own) => land.off || (own ? null : ROAM_OFF);
// A dog sent off the site: it stands still and picks something new to do on its next step. shoo(land, dogs, roam)
// sends off the dogs standing on the site or heading across it (land: the lawn they roam, its roamList; roam: the
// cells they keep off: the build's church's roamOff, land.off; else, with none, ROAM_OFF; null: none, offOf).
const stopped = () => ({ act: 'idle', path: [], until: 0, wag: false, partner: null, lead: false, playing: false });
const offIn = (roam, p) => roam.has(key(fl(p[0]), fl(p[1])));
const off = p => offIn(ROAM_OFF, p);
function shoo(land, dogs, roam = land.off || ROAM_OFF) {
  if (!roam) return;
  for (const d of dogs) {
    const inside = offIn(roam, [d.x, d.y]);
    if (!inside && !(d.path || []).some(p => offIn(roam, p))) continue;
    if (inside) {
      let best = null,
        near = Infinity;
      for (const c of land.roamList) {
        const far = Math.hypot(c[0] + 0.5 - d.x, c[1] + 0.5 - d.y);
        if (far < near) {
          near = far;
          best = c;
        }
      }
      if (best) {
        d.x = best[0] + 0.5;
        d.y = best[1] + 0.5;
      }
    }
    // a runner or playmate left waiting for this dog would wait for good: only the leader ends a game
    const mate = d.partner;
    Object.assign(d, stopped());
    if (mate && mate.partner === d) Object.assign(mate, stopped());
  }
}

// What each lawn looked like before its first event, by its roamList.
const KEPT = new WeakMap();
// Takes the landmark's cells off the lawn (on) or gives them back. land = { walk, roam, roamList } is held by reference
// all over the page, so it is rewritten in place, in its first order (reindeer homes go by the list's order). While
// on, `dogs` standing on a reserved cell or heading across one are sent off. Untouched before the first event.
function reserve(land, on, dogs) {
  on = !!on;
  let kept = KEPT.get(land.roamList);
  if (!kept) {
    if (!on) return;
    kept = {
      walk: [...land.walk],
      roam: [...land.roam],
      list: [...land.roamList],
      also: (land.also || []).map(o => ({ roam: [...o.roam], list: [...o.roamList] })),
      on: false,
    };
    KEPT.set(land.roamList, kept);
  }
  if (kept.on !== on) {
    kept.on = on;
    land.walk.clear();
    for (const k of kept.walk) if (!on || !WALK_OFF.has(k)) land.walk.add(k);
    land.roam.clear();
    for (const k of kept.roam) if (!on || !ROAM_OFF.has(k)) land.roam.add(k);
    land.roamList.length = 0;
    for (const c of kept.list) if (!on || !off(c)) land.roamList.push(c);
    // other roam grounds cut from the same lawn (the winter one, without the polar bears' corner) lose the site too
    for (const [i, o] of (land.also || []).entries()) {
      const k2 = kept.also[i];
      o.roam.clear();
      for (const k of k2.roam) if (!on || !ROAM_OFF.has(k)) o.roam.add(k);
      o.roamList.length = 0;
      for (const c of k2.list) if (!on || !off(c)) o.roamList.push(c);
    }
  }
  if (on) shoo(land, dogs || []);
}

// Takes the landmark's cells off a lawn just built (web/layout-build.js: the event is an input of the build), in place
// before the scene is adopted, keeping the order of what stays: what reserve(land, true) leaves, with nothing kept to
// give back (turning the event off builds the scene again). walk, roam: a church's (walkOff, roamOff), SITE's by
// default.
const keepIf = (list, ok) => {
  const kept = list.filter(ok);
  list.length = 0;
  list.push(...kept);
};
function take(land, walk = WALK_OFF, roam = ROAM_OFF) {
  for (const k of walk) land.walk.delete(k);
  for (const o of [land, ...(land.also || [])]) {
    for (const k of roam) o.roam.delete(k);
    keepIf(o.roamList, c => !offIn(roam, c));
  }
}

export const EventLandmark = {
  SITE,
  MASS,
  WALK_OFF,
  ROAM_OFF,
  site,
  siteAt,
  walkOff,
  roamOff,
  reserve,
  take,
  offOf,
  shoo,
};
