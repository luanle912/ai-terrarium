// The catalogue's build group: what the user builds into the walls from phase 3 on
// (docs/specs/2026-11-20-island-builder-design.md §2, §4.3): the plain and the glass door, the wide and the small
// window (movable: put up, moved and taken down along the walls, web/layout-ops-shell.js); and the fixed pieces of
// today's two walls and floor made items (GĐ3 Task 6, so nothing of the shell's look is hard-coded): the left wall's
// two glass ledges and its row of books, the aisles' dashed lines (with the look's runner) and a word painted on the
// floor. Floors and walls are no definitions: a floor is a region and a wall a run of edges in the
// layout, each with a style (Catalog.FLOOR_STYLES, WALL_STYLES, WALL_KINDS and their colour axes FLOOR_COLORS,
// WALL_COLORS, in web/catalog.js). Today's window (wall.window), the EXIT door (door.exit) and the stairs (stairs) are
// in catalog-office.js and catalog-outdoor.js. Art: web/build-art.js, web/shell-art.js. A hung piece is mounted on an
// edge ('at' + 'u' in the layout), so it takes no floor and blocks nothing; drawn on either wall; mount [z0, z1] is how
// high it hangs. The floor's pieces lie flat (layer 'flat', no block) and say their measure in the item's o:
//   floor.aisle  o { n, mid }: a dashed line n cells long from its anchor cell, `mid` across it (0..1: 0.5 the cell's
//                middle), along y (flipped: along x)
//   floor.word   o { text, dx, dy }: the word (A-Z) painted from (x + dx, y + dy), reading along x (one way round)
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const build = o =>
  item({ group: 'build', ground: 'floor', layer: 'mount', block: 'none', flip: 'kit', movable: true, ...o });
const flat = o => build({ layer: 'flat', flip: 'kit', movable: false, ...o });
export const BUILD_DEFS = [
  // a door in one edge of a wall: a wooden leaf, or a pane in a metal frame
  build({
    id: 'door.plain',
    rot: 1,
    face0: null,
    max: 8,
    height: 44,
    mount: [0, 44],
    label: 'door',
    asset: 'build.door-plain',
  }),
  build({
    id: 'door.glass',
    rot: 1,
    face0: null,
    max: 8,
    height: 44,
    mount: [0, 44],
    label: 'door',
    asset: 'build.door-glass',
  }),
  // a window across four edges of a wall, its sill 15 px up and its frame 52
  build({
    id: 'wall.window-wide',
    rot: 1,
    face0: null,
    max: 8,
    size: [4, 1],
    mask: ['####'],
    height: 52,
    mount: [15, 52],
    label: 'window',
    asset: 'build.window-wide',
  }),
  // a window in one edge of a wall (C2, B15), the wide one's frame and sill
  build({
    id: 'wall.window-small',
    rot: 1,
    face0: null,
    max: 8,
    height: 52,
    mount: [15, 52],
    label: 'window',
    asset: 'build.window-small',
  }),
  // two glass ledges 18 px up, 1.2 and 1.4 cells long with 0.3 between (today's on the left wall)
  build({
    id: 'wall.ledges',
    rot: 1,
    face0: null,
    max: 4,
    size: [3, 1],
    mask: ['###'],
    height: 19,
    mount: [18, 19],
    asset: 'build.ledges',
  }),
  // a shelf board 2.4 cells long, 20 px up, and eight books standing on it (today's on the left wall)
  build({
    id: 'wall.books',
    rot: 1,
    face0: null,
    max: 4,
    size: [3, 1],
    mask: ['###'],
    height: 31,
    mount: [20, 31],
    asset: 'build.books',
  }),
  // the floor's paint: an aisle's dashed line, a word
  flat({ id: 'floor.aisle', rot: 2, face0: null, max: 8, asset: 'build.aisle' }),
  flat({ id: 'floor.word', rot: 2, face0: null, max: 4, flip: 'none', asset: 'build.word' }),
];
Catalog.register(BUILD_DEFS);
