// The catalogue's build group: what the user builds into the walls from phase 3 on
// (docs/specs/2026-11-20-island-builder-design.md §2, §4.3): the plain and the glass door, the wide window. Floors
// and walls are no definitions: a floor is a region and a wall a run of edges in the layout, each with a style
// (Catalog.FLOOR_STYLES, WALL_STYLES, WALL_KINDS and their colour axes FLOOR_COLORS, WALL_COLORS, in web/catalog.js).
// Today's window (wall.window), the EXIT door (door.exit) and the stairs (stairs) are in catalog-office.js and
// catalog-outdoor.js. Art: web/build-art.js. Mounted on an edge ('at' + 'u' in the layout), so they take no floor
// and block nothing; drawn on either wall.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const build = o => item({ group: 'build', ground: 'floor', layer: 'mount', block: 'none', flip: 'kit', ...o });
export const BUILD_DEFS = [
  // a door in one edge of a wall: a wooden leaf, or a pane in a metal frame
  build({ id: 'door.plain', max: 8, height: 44, label: 'door', asset: 'build.door-plain' }),
  build({ id: 'door.glass', max: 8, height: 44, label: 'door', asset: 'build.door-glass' }),
  // a window across four edges of a wall, its sill 15 px up and its frame 52
  build({
    id: 'wall.window-wide',
    max: 8,
    size: [4, 1],
    mask: ['####'],
    height: 52,
    label: 'window',
    asset: 'build.window-wide',
  }),
];
Catalog.register(BUILD_DEFS);
