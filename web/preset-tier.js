// The three tiers of an island template (docs/specs/2026-12-09-island-presets-foundation-design.md §2; D10, PO
// 09/12/2026: the shell keeps the whole garden). Pure.
//   PresetTier.of(doc, tier)  a new document of doc cut to tier; doc is never changed. An unknown tier is full.
//     full   the template as it is
//     shell  the building empty: floors, walls, paths, cover and the animals as they are; of the pieces, the doors and
//            windows, the stairs, the outdoor blocks (restroom, smoking corner, kennels), the scenery, every piece of
//            the garden (one that stands on grass, or on either ground where no floor is) and the blockers there.
//            Gone: what stands, lies or hangs indoors (desks, pantry, rugs, wall art) and the event's pieces
//     land   the island bare: no floor, wall or path; the scenery, the greenery (GREENERY), the cover, the
//            blockers that stand on grass, the animals, and the smoking corner, the bench and the igloo (AMENITIES, at
//            every size: a medium island without them leaves its build pending, Done off, as Clear all does on main).
//            The restroom cannot stay: it hangs on a building (block.attach). So a medium land waits for a building
//            with a restroom before Done, as Clear all does
//   PresetTier.TIERS, PresetTier.GREENERY, PresetTier.AMENITIES
// The rule is where a piece stands (its definition's ground), not its catalogue group: the office group holds fences,
// fountains and swings, and the door out (09/12/2026). A piece on a host (on) goes when its host goes.
import { Catalog } from './catalog.js';

const TIERS = Object.freeze(['land', 'shell', 'full']);
const GREENERY = Object.freeze(['tree', 'bush', 'rock', 'mushroom', 'tree-sakura', 'tree-palm', 'flower-bed']);
const AMENITIES = Object.freeze(['block.smoking', 'bench', 'igloo']);
const STRUCTURE = d => d.startsWith('door.') || d.startsWith('wall.window') || d === 'stairs' || d.startsWith('block.');

function floorCells(doc) {
  const out = new Set();
  for (const f of doc.floors || []) for (let i = 0; i < f.n; i++) out.add(f.x + i + ',' + f.y);
  return out;
}

function keepOf(doc, tier) {
  const indoors = floorCells(doc);
  const outside = it => it.x !== undefined && !indoors.has(it.x + ',' + it.y);
  if (tier === 'land')
    return (it, def) =>
      def.group === 'scenery' ||
      GREENERY.includes(it.d) ||
      AMENITIES.includes(it.d) ||
      (it.d === 'blocker' && outside(it));
  return (it, def) =>
    def.group !== 'event' &&
    (STRUCTURE(it.d) ||
      def.group === 'scenery' ||
      def.ground === 'grass' ||
      (def.ground === 'both' && !it.on && outside(it)));
}

function of(doc, tier) {
  const out = structuredClone(doc);
  if (tier !== 'shell' && tier !== 'land') return out;
  const keep = keepOf(doc, tier);
  const kept = new Set();
  // hosts first: a piece on a host is kept only with it (one level: hosts stand on the ground)
  for (const it of out.items) {
    const def = Catalog.get(it.d);
    if (!it.on && def && keep(it, def)) kept.add(it.id);
  }
  for (const it of out.items) {
    const def = Catalog.get(it.d);
    if (it.on && def && keep(it, def) && it.on.every(h => kept.has(h))) kept.add(it.id);
  }
  out.items = out.items.filter(it => kept.has(it.id));
  if (tier === 'land') {
    out.floors = [];
    out.walls = [];
    out.paths = [];
  }
  return out;
}

export const PresetTier = { of, TIERS, GREENERY, AMENITIES };
