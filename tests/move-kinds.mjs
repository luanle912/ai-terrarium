// The move test's results (tests/move-test.test.mjs checks them, both ways): the kinds whose items draw where they are
// moved, and the ones that do not, each with why. tests/catalog-coverage.test.mjs reads the same lists: exactly the
// definitions of the MOVABLE kinds are movable.
import { loadWeb } from './web.mjs'

// The kinds that fail, each with why (phase 2 makes them pass, then moves them to MOVABLE).
export const FAILS = {
  shelf: 'scene-pinned: drawOfficeShelf (web/office-draw-fixtures.js) draws SHELF[0] (office-instances.js), today\'s ' +
    'place, whatever the item says, and so does the look\'s garland on it (dressShelf, SHELF_AT in ' +
    'office-draw-festive.js); phase 2 hands both the item\'s cell',
  tree: 'reads hash(x, y) at its tile: spring blossoms, autumn and bare twigs, the Christmas firs (island-art-season.js ' +
    'drawSeasonTree); and the holiday trees are chosen by position (SeasonIsland.holidayTrees); needs the shape cell ' +
    's and P\' (spec 3.3)',
  bush: 'reads hash(x, y) at its tile: size and berries (island-art.js drawBush); needs s and P\'',
  rock: 'reads hash(x, y) at its tile: its size (island-art.js drawRock); needs s and P\'',
  mushroom: 'reads hash(x, y) at its tile: colour, one or two caps (island-art.js drawMushroom); needs s and P\'',
}
// The kinds that pass: their definitions may be marked movable.
// pantry since phase 2 Task 3: the draw graph orders its pieces (spec 4.2); PantryItems.depths only breaks ties
export const MOVABLE = ['desk', 'pot', 'pantry', 'kennel', 'lamp', 'bench']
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
}
// the definitions that may be moved: those of the MOVABLE kinds
export const MOVABLE_DEFS = MOVABLE.flatMap(k => DEFS[k])
