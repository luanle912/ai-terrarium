// Brings a saved layout document up to LayoutSchema.VERSION, one version at a time (web/layout-schema.js). Pure.
//   up(doc)  { doc, from } (from: the version it was saved at; doc the same object when nothing changed), with
//            shrunk: true when LayoutShrink moved or dropped something (a small or large island saved before GĐ4a
//            Task 12)
//            | { error }  not a document, an unknown version, or one newer than this page knows
// STEPS[n] turns a version-n document into a version-(n + 1) one; none yet, version 1 is the first.
// Then, at any version, the fix-ups (FIXES): a document saved from an older default whose shell is still that
// default's, as shipped, takes what the default has gained since (oldDefault below). A document whose walls or floors
// the user changed is never touched, and a fixed one no longer matches, so a fix-up runs once. A zone's project name
// saved before LayoutSchema.PROJECT_MAX (GĐ3) is cut to it, so the document still cleans (longProjects). A path's
// tile or a flower off the land (before surface.land) is dropped (LayoutLand.clean); a small or large island saved
// before it shrank (GĐ4a Task 12) fits its land again (LayoutShrink.fix). The default's clock and books where it had
// them, and its EXIT door, before GĐ5 R8 take the u it lays them out with now (hungSince).
import { LayoutSchema } from './layout-schema.js';
import { LayoutRuns } from './layout-runs.js';
import { LayoutLand } from './layout-land.js';
import { LayoutShrink } from './layout-shrink.js';

const STEPS = {};

// ---- the default before GĐ3 Task 6 ----
// Its floor was one wood-light run a row (the pantry drawn as tiles and planks by today's painter, from its zone) and
// its glass ledges, books, aisles and pantry word were drawn from fixed lists. Its walls (the same since then) and its
// floors, as shipped: 'e n k st open' a wall.
const OLD_W = 27,
  OLD_H = 14,
  PLANTER_X = 20,
  PLANKS = 9;
const WALLS = [
  '0,0,n 27 wall white ',
  '0,0,w 7 wall white ',
  '0,7,w 1 wall white door',
  '0,8,w 6 wall white ',
  ...['8,0,w 3', '8,4,w 2', '8,8,w 3', '8,12,w 2', '0,6,n 3', '5,6,n 3', '11,6,n 3', '16,6,n 3'],
  ...['11,0,w 3', '11,4,w 2', '11,8,w 3', '11,12,w 2', '19,0,w 3', '19,4,w 2', '19,8,w 3', '19,12,w 2'],
  ...['0,8,n 3', '5,8,n 3', '11,8,n 3', '16,8,n 3'],
]
  .map(w => (w.split(' ').length > 2 ? w : w + ' low glass '))
  .concat(['20,0,w 6 planter  ', '20,8,w 6 planter  ']);
const wallSig = w => [w.e, w.n, w.k, w.st || '', w.open || ''].join(' ');
// the old default's walls in any order (as shipped, or in LayoutRuns' order since GĐ3 Task 8)
const SIGS = [...WALLS].sort().join('|');
const plainKeys = (o, keys) => Object.keys(o).length === keys.length && keys.every(k => k in o);
function oldDefault(doc) {
  const { floors, walls } = doc;
  if (!Array.isArray(floors) || !Array.isArray(walls) || floors.length !== OLD_H || walls.length !== WALLS.length)
    return false;
  const floorsOk = floors.every(
    (f, y) =>
      f &&
      plainKeys(f, ['y', 'x', 'n', 'st', 'lv']) &&
      f.y === y &&
      f.x === 0 &&
      f.n === OLD_W &&
      f.st === 'wood-light' &&
      f.lv === 1,
  );
  return floorsOk && walls.every(w => w && !('c' in w)) && walls.map(wallSig).sort().join('|') === SIGS;
}
// What the default has gained since: the pantry's own floor (kitchen tiles in the back rows, planks from row PLANKS)
// and the pieces, with the default's ids (another id when that one is taken).
const FLOORS = Array.from({ length: OLD_H }, (_, y) => [
  { y, x: 0, n: PLANTER_X, st: 'wood-light', lv: 1 },
  { y, x: PLANTER_X, n: OLD_W - PLANTER_X, st: y < PLANKS ? 'tile' : 'wood-dark', lv: 1 },
]).flat();
const PIECES = [
  { id: 'ledges', d: 'wall.ledges', at: '0,1,w', u: 0.3 },
  { id: 'books', d: 'wall.books', at: '0,9,w', u: 0.2875 },
  { id: 'aisle.0', d: 'floor.aisle', x: 9, y: 0, o: { n: 14, mid: 0.5 } },
  { id: 'aisle.1', d: 'floor.aisle', x: 0, y: 7, f: 1, o: { n: 20, mid: 0 } },
  { id: 'aisle.2', d: 'floor.aisle', x: 19, y: 0, o: { n: 14, mid: 0.5 } },
  { id: 'word', d: 'floor.word', x: 21, y: 13, o: { text: 'PANTRY', dx: 0.3, dy: 0.2 } },
];
const placeOf = it => JSON.stringify([it.d, it.at, it.u, it.x, it.y, it.f]);
function gainedSinceTask6(doc) {
  if (!oldDefault(doc)) return doc;
  const items = Array.isArray(doc.items) ? doc.items : [],
    ids = new Set(items.map(it => it && it.id)),
    at = new Set(items.map(it => it && placeOf(it)));
  let nextId = Number.isInteger(doc.nextId) ? doc.nextId : 1;
  const add = [];
  for (const p of PIECES) {
    if (at.has(placeOf(p))) continue;
    const it = JSON.parse(JSON.stringify(p));
    if (ids.has(it.id)) {
      while (ids.has('i' + nextId)) nextId++;
      it.id = 'i' + nextId++;
    }
    ids.add(it.id);
    add.push(it);
  }
  // the walls as they are, written in LayoutRuns' order (the same shape: the default's walls, GĐ3 Task 8)
  const walls = LayoutRuns.walls(LayoutRuns.edges(doc.walls));
  const out = { ...doc, floors: FLOORS.map(f => ({ ...f })), walls, items: [...items, ...add] };
  if (Number.isInteger(doc.nextId) || nextId !== (Number.isInteger(doc.nextId) ? doc.nextId : 1)) out.nextId = nextId;
  return out;
}
// The default's clock and row of books as saved before GĐ5 R8: since then a hung piece's art is centred on its span
// [u, u + its length) (web/mount-side.js artU), and the default lays them out with u that much less, so they draw
// where they did. A document saved with the default's own (its id, on that edge, at that u: a piece put up in the
// builder has another id and no u) takes the new u, so it draws as it did too; once moved, it no longer matches (runs
// once). A user's own piece on that edge, whatever its u, is never touched (review M2).
// The default's EXIT door likewise (GĐ5 R8 fix round 2, the PO: its old look): saved with no u, its leaf on its
// opening's start corner; now u -0.5, its span [-0.5, 0.5) where that leaf is (a door the builder put there has another
// id, or was moved there and back: then it is the default's own, at the default's place).
const HUNG_U = [
  ['clock', 'clock', '0,12,w', 0.8, 0.3],
  ['books', 'wall.books', '0,9,w', 0.6, 0.2875],
  ['exit', 'door.exit', '0,7,w', undefined, -0.5],
];
function hungSince(doc) {
  const items = doc.items;
  if (!Array.isArray(items)) return doc;
  const was = it => it && HUNG_U.find(([id, d, at, u]) => it.id === id && it.d === d && it.at === at && it.u === u);
  if (!items.some(was)) return doc;
  return { ...doc, items: items.map(it => (was(it) ? { ...it, u: was(it)[4] } : it)) };
}
// Project names over LayoutSchema.PROJECT_MAX cut to it (the rest of each zone as it is); the same doc when none is.
function longProjects(doc) {
  const zones = doc.zones;
  const long = z => z && typeof z.project === 'string' && z.project.length > LayoutSchema.PROJECT_MAX;
  if (!Array.isArray(zones) || !zones.some(long)) return doc;
  return {
    ...doc,
    zones: zones.map(z => (long(z) ? { ...z, project: LayoutSchema.clipProject(z.project) } : z)),
  };
}
// Path tiles and flowers off the land of the document's size (saved before surface.land, GĐ4a fix wave): dropped, a
// run cut round them (LayoutLand.clean), so the document builds with no reject and draws nothing in the sky.
// A small or large island saved before GĐ4a Task 12 made it a fifth smaller: its scenery moved to where the land had
// it then (LayoutShrink.AT), what lies off the land now dropped (LayoutShrink.fix, before LayoutLand.clean cuts the
// paths' tiles and flowers); up() says so (shrunk), and the server tells the page as it does of a migrated file.
// GĐ4b Task 3 adds no step (Q12): a small or large island saved in GĐ4a holds its lake, mountain, falls, pavilion and
// fishing chair as items where the land had them (IslandLand.SHIFT, now gone); since the scenery is built from its
// items, they stay just where they are and the island looks as it did (its mountain's cells now the stamp's mask and
// shadow, not every land cell behind the ridge). A blank medium island saved before keeps them likewise.
// GĐ4b Task 3: a GĐ4a small or large island's lake takes the medium lake's shape tile (LayoutShrink.seed), so its life
// is drawn as it was; no notice (nothing of the user's changes).
const FIXES = [hungSince, gainedSinceTask6, longProjects, LayoutShrink.fix, LayoutShrink.seed, LayoutLand.clean];

function up(doc) {
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return { error: 'not a layout document' };
  const from = doc.v;
  if (!Number.isInteger(from) || from < 1) return { error: `unknown version ${JSON.stringify(from)}` };
  if (from > LayoutSchema.VERSION) return { error: `version ${from} is newer than ${LayoutSchema.VERSION}` };
  let out = doc;
  for (let v = from; v < LayoutSchema.VERSION; v++) {
    if (!STEPS[v]) return { error: `no step from version ${v}` };
    out = { ...STEPS[v](out), v: v + 1 };
  }
  let shrunk = false;
  for (const f of FIXES) {
    const was = out;
    out = f(out);
    if (f === LayoutShrink.fix && out !== was) shrunk = true;
  }
  return shrunk ? { doc: out, from, shrunk } : { doc: out, from };
}

export const LayoutMigrate = { up };
