// The move test's results (tests/move-test.test.mjs checks them, both ways): the kinds whose items draw where they are
// moved, and the ones that do not, each with why. tests/catalog-coverage.test.mjs reads the same lists: exactly the
// definitions of the MOVABLE kinds, and the PAINTER_ONLY ones, are movable.
import { loadWeb } from './web.mjs'

// The kinds that fail, each with why (phase 2 made them pass, then moved them to MOVABLE). None since GĐ2 Task 6.
export const FAILS = {}
// The kinds that pass: their definitions may be marked movable.
// pantry since phase 2 Task 3: the draw graph orders its pieces (spec 4.2); PantryItems.depths only breaks ties.
// shelf, smoking, igloo, tree, bush, rock, mushroom since GĐ2 Task 6: the shelf draws where its item stands
// (office-instances.js shelfOf), the smoking corner and the igloo read the build's SMOKE and BEARS, the island's pieces
// keep their shape cell s (ItemPaint.shape, P' of spec 3.3) and a holiday tree its flag.
// prettier-ignore
export const MOVABLE = ['desk', 'pot', 'shelf', 'pantry', 'kennel', 'smoking', 'igloo', 'tree', 'bush', 'lamp', 'bench',
  'rock', 'mushroom']
// Definitions no loop of the live page draws yet (the furniture kit's pieces the game has never stood anywhere, and the
// new tables): no default item to move, so the move test has nothing of theirs to compare. Each is drawn by its
// painter alone, at the kit's origin (web/item-paint.js, family K), and tests/item-paint.test.mjs checks that painter
// draws the same picture at any origin; GĐ2 Task 6 marks them movable on that (the plan's list).
export const PAINTER_ONLY = ['bookshelf', 'coffee-bar', 'fridge', 'cooler', 'vending', 'table.pantry', 'table.dining',
  'plants', 'rug']
// Each kind's definitions (the pantry's: every pantry.<name>).
export const DEFS = {
  desk: ['desk'],
  pot: ['pot'],
  shelf: ['shelf'],
  pantry: loadWeb('catalog-pantry').PANTRY_DEFS.map(d => d.id).filter(id => id.startsWith('pantry.')),
  kennel: ['block.kennel'],
  lamp: ['lamp'],
  bench: ['bench'],
  tree: ['tree'],
  bush: ['bush'],
  rock: ['rock'],
  mushroom: ['mushroom'],
  smoking: ['block.smoking'],
  igloo: ['igloo'],
}
// the definitions that may be moved: those of the MOVABLE kinds, and the painter-only ones
export const MOVABLE_DEFS = [...MOVABLE.flatMap(k => DEFS[k]), ...PAINTER_ONLY]
