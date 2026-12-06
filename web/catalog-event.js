// The catalogue's event group: what the game places itself while the Christmas event is on (the cathedral, which it
// places in the default too, is a block of no event's, web/catalog-blocks.js). People who never built keep today's
// events; for the others the game places none (spec 12.2). Beside them the pieces the user places that stand only at
// times (`when`), the snowman and the reindeer.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

export const EVENT_DEFS = [
  // the big tree indoors, the default's at the crossing of the corridors (EventLogic.TREE_AT, TREE_ANCHOR): its box
  // takes all four cells of its 2 x 2 for placement (PO 01/12/2026: nothing else is placed there), but it blocks
  // nobody's way (block 'none', PO 01/12/2026): people walk through and behind it, nobody stops on its trunk's column
  // (BuildEvent.trunkOff). It is drawn as its trunk's column (parts), so who walks over the presents in front of it
  // is drawn in front; its art stands as before, its foot in the middle of that column (BuildEvent.foot). People come
  // to look at the presents on the cell they lie on (its 'gift' spot, flipped with it: BuildEvent.gift). Movable since
  // GĐ3 Task 12: it stands, and is drawn, where its item does; the default's is placed by the build while Christmas is
  // on (LayoutDefault.eventItems)
  item({
    id: 'event.big-tree',
    rot: 1,
    face0: null,
    max: 1,
    movable: true,
    group: 'event',
    size: [2, 2],
    mask: ['##', '##'],
    block: 'none',
    parts: [[0, 0, 1, 2]],
    ground: 'floor',
    height: 80,
    limit: 'plant',
    event: 'christmas',
    spots: [{ act: 'gift', tile: [1, 1], pt: [1.3, 1.4], front: false, event: true }],
    asset: 'plants.big-tree',
  }),
  // the snowman (R6, PO 2026-11-25): winter's snowman as a piece the user places on the lawn, one cell that nobody
  // walks through, standing while the shown season is winter or an event is on (when), else kept hidden in the
  // document as the big tree is out of Christmas. No event of its own: the game never places it, and an island holds
  // up to six. Its colour axis is its look (web/island-art-season.js drawSnowman): the red scarf and top hat, the
  // blue scarf and bucket, the small one in a green scarf
  item({
    id: 'event.snowman',
    rot: 1,
    face0: null,
    max: 6,
    movable: true,
    group: 'event',
    height: 34,
    when: ['christmas', 'winter'],
    // (on the open lawn only: off the paths too, the trails and the tile runs: LayoutRules fit.ground)
    rules: ['off-path'],
    colors: [['#d94a5a', '#3e8ed0', '#46a758']],
    asset: 'outdoor.snowman',
  }),
  // the reindeer (PO 01/12/2026): a Christmas reindeer's home the user places on the lawn, one cell off the paths;
  // the reindeer grazes round it within EventCritters.RANGE and comes back (web/event-critters.js homes). It stands
  // while Christmas is on (when), else kept hidden in the document as the big tree is. It blocks nobody's way (the
  // reindeer itself is drawn, never the item: web/office-draw-critters.js). Up to three, as today's three
  item({
    id: 'event.reindeer',
    rot: 1,
    face0: null,
    max: 3,
    movable: true,
    group: 'event',
    block: 'none',
    height: 20,
    when: ['christmas'],
    rules: ['off-path'],
    asset: 'animals.reindeer',
  }),
];
Catalog.register(EVENT_DEFS);
