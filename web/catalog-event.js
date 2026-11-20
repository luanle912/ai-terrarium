// The catalogue's event group: what the game places itself while the Christmas event is on (the cathedral is a
// block, web/catalog-blocks.js). People who never built keep today's events; for the others the game places none
// (spec 12.2).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

export const EVENT_DEFS = [
  // the big tree indoors, at the crossing of the corridors: its foot between its two cells (EventLogic.TREE_AT,
  // TREE_CELLS), nobody walks over them while it stands; the presents lie at its foot, where people come to look
  // (its '.' cells, in front of its trunk's cells either way round: holes 'front', walkable as before)
  item({
    id: 'event.big-tree',
    max: 1,
    group: 'event',
    size: [2, 2],
    mask: ['#.', '#.'],
    holes: 'front',
    ground: 'floor',
    height: 80,
    limit: 'plant',
    event: 'christmas',
    spots: [{ act: 'gift', tile: [1, 1], pt: [1.3, 1.4], front: false, event: true }],
    asset: 'plants.big-tree',
  }),
];
Catalog.register(EVENT_DEFS);
