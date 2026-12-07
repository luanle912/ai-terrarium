// The move test's results (tests/move-test.test.mjs checks them, both ways): the kinds whose items draw where they are
// moved, and the ones that do not, each with why. tests/catalog-coverage.test.mjs reads the same lists: exactly the
// definitions of the MOVABLE kinds are movable.
import { loadWeb } from './web.mjs'

// The kinds that fail, each with why (phase 2 made them pass, then moved them to MOVABLE). None since GĐ2 Task 6.
export const FAILS = {}
// The kinds that pass: their definitions may be marked movable.
// pantry since phase 2 Task 3: the draw graph orders its pieces (spec 4.2); PantryItems.depths only breaks ties.
// shelf, smoking, igloo, tree, bush, rock, mushroom since GĐ2 Task 6: the shelf draws where its item stands
// (office-instances.js shelfOf), the smoking corner and the igloo read the build's SMOKE and BEARS, the island's pieces
// keep their shape cell s (ItemPaint.shape, P' of spec 3.3) and a holiday tree its flag.
// prettier-ignore
// kit since GĐ2 Task 6 (fix round 1): the furniture kit's pieces the game never stood anywhere and the new tables,
// drawn by their painters (web/office-draw-paint.js); the move test places one of each on the lawn.
// lake, mountain since GĐ4b Task 4: drawn from their stamps (web/scenery-stamp.js) wherever their item stands, the
// lake's life from its shape tile s; the move test moves one alone in the middle of the large island (each size:
// the small ones since GĐ4b Task 7).
// falls since GĐ4b Task 5: poured by the island's life wherever its item stands on a lake's lip over the sea, its
// sheet's length from its shape tile's lip; the move test moves one along the large island's south-west shore.
// pavilion, fishing-chair since GĐ4b Task 6: the pavilion is the bake's sprite on its pillar's cell (its stones the
// lake's life), the chair its painter's on its own cell (no rod since Task 6); the move test moves each (+2, +1) on the
// default (the pavilion stays on the lake's water, the chair shown: its hide dropped, as its first edit does).
export const MOVABLE = ['desk', 'pot', 'shelf', 'pantry', 'kennel', 'kit', 'smoking', 'igloo', 'tree', 'bush', 'lamp',
  'bench', 'rock', 'mushroom', 'lake', 'mountain', 'falls', 'pavilion', 'fishing-chair']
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
  lake: ['scenery.lake.l', 'scenery.lake.s'],
  mountain: ['scenery.mountain.l', 'scenery.mountain.s'],
  falls: ['scenery.falls'],
  pavilion: ['pavilion'],
  'fishing-chair': ['fishing-chair'],
  smoking: ['block.smoking'],
  igloo: ['igloo'],
  kit: ['bookshelf', 'coffee-bar', 'fridge', 'cooler', 'vending', 'table.pantry', 'table.dining', 'plants', 'rug',
    'lamp.desk', 'plant.fern', 'plant.grass', 'plant.tree', 'bookshelf.one', 'island-bar',
    'bed.single', 'bed.bunk', 'wardrobe', 'standing-fan',
    'nightstand', 'rug.small', 'sideboard', 'room-divider', 'ceiling-fan', 'fence', 'bathroom',
    'meeting-table', 'whiteboard-stand', 'printer', 'server-rack', 'filing-cabinet', 'trash-bin', 'coat-rack',
    'beanbag', 'reception-desk', 'bed.double', 'vanity-table', 'tv-stand', 'washing-machine',
    'dining-table-home', 'shoe-cabinet', 'clothes-rack', 'fireplace', 'piano', 'aquarium', 'stove',
    'toaster-kettle', 'pool-table', 'drink-vending', 'sofa-l', 'water-dispenser-home',
    'speaker-tower', 'plant-monstera', 'plant-cactus', 'plant-bamboo', 'plant-bonsai', 'tree-sakura',
    'tree-palm', 'flower-bed', 'wooden-bridge', 'fountain', 'swing', 'lounger-umbrella', 'bbq-grill',
    'mailbox', 'stone-lantern', 'well', 'bicycle',
    'standing-desk', 'streaming-pod', 'gpu-cluster', 'printer-3d', 'soldering-bench', 'robot-arm', 'phone-booth',
    'podcast-desk', 'vr-stand', 'ups-battery', 'mech-kb-case', 'desk-organizer', 'rubber-duck', 'mini-succulent',
    'ring-light', 'cable-mat', 'pastry-case', 'boba-counter', 'icecream-cart', 'popcorn-cart', 'jukebox',
    'bistro-table', 'patio-umbrella-table', 'bread-rack', 'coffee-barrel', 'menu-aframe', 'cafe-arch-lights',
    'cake-stand', 'pourover-set', 'waffle-maker', 'pos-register', 'copper-pots', 'cafe-doormat', 'espresso-bench',
    'persian-rug', 'braided-rug', 'globe-stand', 'aroma-diffuser', 'hanging-pothos', 'rice-cooker', 'fruit-bowl',
    'tree-pine', 'tree-maple', 'tree-willow', 'hedge-trim', 'hedge-corner', 'wildflower-patch', 'veggie-patch',
    'moss-boulders', 'tree-stump', 'bamboo-grove', 'garden-pergola', 'rose-arch', 'torii-gate', 'mini-greenhouse',
    'garden-gazebo', 'stone-wall', 'wooden-signpost', 'stepping-stone-pad', 'campfire-pit', 'glamping-tent',
    'picnic-table', 'tree-hammock', 'stargaze-telescope', 'outdoor-easel', 'picnic-blanket',
    'shinden.fuzukue-desk', 'shinden.tatami-mat', 'shinden.byobu-screen', 'shinden.kicho-curtain',
    'shinden.chabudai-meet', 'shinden.irori-hearth', 'shinden.tansu-shelf', 'shinden.tea-bar',
    'shinden.chodai-bed', 'shinden.andon-lamp', 'shinden.ikebana-stand', 'shinden.koto-stand'],
}
// The shell's pieces (GĐ3 Task 8): movable by the shell's edits rather than the move test's (+2, +1) cells. The doors
// and what hangs on the walls are put up, moved along the walls and taken down by web/layout-ops-shell.js (addDoor,
// addMount, moveMount, removeItems: tests/layout-ops-shell.test.mjs); the stairs, the partition and the zone sign
// stand on cells, edited by the shell's tools (GĐ3 Tasks 13-15; the stairs' place is in the island's bake key).
export const SHELL_DEFS = ['door.exit', 'door.plain', 'door.glass', 'wall.window', 'wall.window-wide',
  'wall.window-small', 'clock', 'usage-board', 'wall.decor', 'wall.ledges', 'wall.books', 'stairs', 'partition',
  'sign.zone', 'aircon', 'painting', 'wall-shelf', 'wall-tv', 'bar-shelf',
  'kanban-board', 'acoustic-panel', 'neon-code', 'status-wall', 'chalkboard-menu', 'cafe-awning', 'wall-tapestry',
  'window-curtains', 'wall-sconce',
  'shinden.shitomido', 'shinden.shoji-door', 'shinden.sudare', 'shinden.kakejiku', 'shinden.ranma',
  'shinden.lantern-wall']
// The blocks moved by a rule of their own rather than the move test's (+2, +1) cells (GĐ3 Task 11): the restroom
// moves as one block against a floor's edge (attach-floor, LayoutRules block.attach); moved (+2, +1) off the
// default's office it would stand against no floor (tests/restroom-move.test.mjs moves it where it may stand).
// GĐ3 Task 12: the church and the big tree, the Christmas event's pieces, which the default holds only while the event
// is on, so the move test's default has neither (tests/church-item.test.mjs moves them: the church's bake, lights and
// dogs' cells at its item, the tree's presents' spot and drawing at its own).
// R6: the snowman, a piece the default never holds (its snowmen are the game's own), moved as any one-cell piece
// (tests/snowman-item.test.mjs places it). PO 01/12/2026: the reindeer likewise (tests/reindeer-item.test.mjs).
export const BLOCK_DEFS = ['block.restroom', 'block.church', 'event.big-tree', 'event.snowman', 'event.reindeer',
  'place.coffee-kiosk', 'place.ramen-stall', 'place.night-market', 'place.onsen-ryokan', 'place.resort-pool',
  'place.amphitheater', 'place.pagoda-complex', 'place.tennis-court', 'place.ferris-fair', 'place.observatory',
  'place.tsuridono', 'place.chumon-gate', 'place.shinden-pavilion',
  'desk.shinden', 'shinden.koran-veranda', 'shinden.watadono', 'shinden.tsuijibei', 'shinden.taikobashi',
  'shinden.yarimizu', 'shinden.karesansui', 'shinden.tachibana', 'shinden.tsuijibei-corner', 'shinden.chumon-ro',
  'shinden.yarimizu-turn', 'shinden.shirasu-rock']
// the definitions that may be moved: those of the MOVABLE kinds, the shell's and the blocks'
export const MOVABLE_DEFS = [...MOVABLE.flatMap(k => DEFS[k]), ...SHELL_DEFS, ...BLOCK_DEFS]
