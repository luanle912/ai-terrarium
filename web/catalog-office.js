// The catalogue's office group: what stands in the office or hangs on its walls today (web/office-instances.js,
// web/office-draw.js), then the pieces of the furniture kit the game has never stood anywhere (OfficeDecor.F, shown on
// /assets) and the new desk lamp and zone sign. Colour axes (spec 12.8) only on what is drawn from a palette: the desk
// and its chair, the pot; the first colour of each is today's.
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const office = o => item({ group: 'office', ground: 'floor', ...o });
export const OFFICE_DEFS = [
  // a workstation: the desk on the back row, its chair on the front row (kept free), one seat and the monitor's light
  office({
    id: 'desk',
    rot: 4,
    face0: 'sw',
    flip: 'mirror',
    max: 32,
    maxBy: { xs: 8, s: 16, l: 38 },
    movable: true,
    size: [2, 2],
    mask: ['##', 'ss'],
    ground: 'both',
    height: 22,
    limit: 'desk',
    // its top (the wood, 12 px up: decor-furniture.js F.desk) holds one thing, right of the monitor: a desk lamp's
    // foot (its art's 0.5, 0.5) lands at 1.65, 0.5
    surface: { z: 12, slots: [[1.15, 0]] },
    seats: [{ tile: [0, 1], pt: [1, 1.45] }],
    props: ['monitor'],
    // the desk's wood (decor-furniture.js F.desk), the chair's fabric (F.chairBase)
    colors: [
      ['#c79a6b', '#e8dcc6', '#6b4a32'],
      ['#5b6b94', '#e07a5f', '#46a758'],
    ],
    label: 'desk',
    asset: 'office.desk',
  }),
  // the pot plant: a 0.4-tile box round the middle of its cell, on the floor or the lawn (US-22)
  // the pot's colour by day (THEMES.day.pot); the first follows the theme (the white one's too), the others are the
  // pot's own day/night tones (office-draw-fixtures.js POT_TONES) and ignore the white theme
  office({
    id: 'pot',
    rot: 1,
    face0: null,
    max: 120,
    maxBy: { xs: 32, s: 64, l: 144 },
    ground: 'both',
    movable: true,
    height: 24,
    limit: 'plant',
    colors: [['#d0743c', '#f6f4ee', '#3d4970']],
    label: 'plant.pot',
    asset: 'office.pot-plant',
  }),
  // the free-standing shelf against the back wall (SHELF: 0.9 x 0.4 tiles, 42 px); movable since GĐ2 Task 6 (it draws
  // where its item stands, office-instances.js shelfOf). Its top (42 px) holds one thing, in its middle.
  office({
    id: 'shelf',
    rot: 4,
    face0: 'sw',
    max: 4,
    movable: true,
    height: 42,
    surface: { z: 42, slots: [[0.5, 0.25]] },
    label: 'shelf',
    asset: 'office.shelf',
  }),
  // wall-mounted: they take no floor, so they block nothing; moved along the walls (web/layout-ops-shell.js)
  office({
    id: 'clock',
    rot: 1,
    face0: null,
    movable: true,
    max: 4,
    layer: 'mount',
    block: 'none',
    height: 18,
    mount: [33, 51],
    flip: 'kit',
    label: 'clock',
    asset: 'office.clock',
  }),
  // the usage board: 78 px along the left wall from y 4.9 toward the back corner, 48 px tall, its top 50 px up (its
  // mount: its frame, z 2..50, GĐ5 R8 fix round 1; height stays its old box's, the inventory card's frame)
  office({
    id: 'usage-board',
    rot: 1,
    face0: null,
    movable: true,
    max: 1,
    size: [1, 5],
    mask: ['#', '#', '#', '#', '#'],
    layer: 'mount',
    block: 'none',
    height: 98,
    mount: [2, 50],
    flip: 'kit',
    label: 'board.usage',
    asset: 'office.usage-board',
  }),
  // a window on the back wall: the sill runs 2.55 tiles from 0.2 past its x
  office({
    id: 'wall.window',
    rot: 1,
    face0: null,
    movable: true,
    max: 8,
    size: [3, 1],
    mask: ['###'],
    layer: 'mount',
    block: 'none',
    height: 54,
    mount: [15, 54],
    flip: 'kit',
    label: 'window',
    asset: 'office.window',
  }),
  // the EXIT door on the left wall: the kit stands at y 5.5, the leaf and the mat cover the next two rows
  office({
    id: 'door.exit',
    rot: 1,
    face0: null,
    movable: true,
    max: 1,
    size: [1, 3],
    mask: ['#', '#', '#'],
    layer: 'mount',
    block: 'none',
    height: 44,
    mount: [0, 44],
    flip: 'kit',
    label: 'door',
    asset: 'office.door',
  }),

  // ---- the furniture kit's pieces the live game never draws (assets-cat-office.js), drawn one way round ----
  // (movable since GĐ2 Task 6: drawn by their painters, web/office-draw-paint.js; move-kinds.mjs kind kit)
  // the bookshelf against the back wall: 1.2 x 0.42 tiles, 54 px with the trophy on top; its top board (36.5 px) holds
  // the books and the trophy today, one slot each
  office({
    id: 'bookshelf',
    rot: 4,
    face0: 'sw',
    flip: 'mirror',
    max: 8,
    movable: true,
    size: [2, 1],
    mask: ['##'],
    height: 54,
    surface: {
      z: 36.5,
      slots: [
        [0.3, 0.25],
        [0.85, 0.22],
      ],
    },
    asset: 'office.bookshelf',
  }),
  // the glass partition: 2.4 tiles along x, then 1.8 along y at its far end; drawn as two parts (Catalog.parts), the
  // two cells its L leaves are in front of them both ways round, so people walk them (holes: 'front')
  office({
    id: 'partition',
    rot: 4,
    face0: 'sw',
    movable: true,
    max: 8,
    size: [3, 2],
    mask: ['###', '..#'],
    holes: 'front',
    height: 21,
    asset: 'office.partition',
  }),
  // three plants in pots: a fern, grass and a little tree
  office({
    id: 'plants',
    rot: 1,
    face0: null,
    max: 8,
    movable: true,
    size: [2, 2],
    mask: ['##', '##'],
    height: 32,
    limit: 'plant',
    asset: 'office.plants',
  }),
  // the double planter's three plants, one to a cell (GĐ5 FW5 R4, the PO: "two plants take up 4 cells"): what the
  // inventory offers in its stead, each with its max; the double planter stays for the documents that hold one
  ...[
    ['plant.fern', 32],
    ['plant.grass', 32],
    ['plant.tree', 38],
  ].map(([id, height]) =>
    office({
      id,
      rot: 1,
      face0: null,
      max: 8,
      movable: true,
      height,
      limit: 'plant',
      asset: 'office.' + id.replace('.', '-'),
    }),
  ),
  // the bookshelf on one cell (GĐ5 FW5 R4): the kit's 1.2-tile bookshelf drawn an eighth of a cell back
  // (decor-furniture.js), so it sits on its cell either way round; the two-cell one above stays for the documents
  // that hold one, the inventory offers this one. Its top's slots are the old one's, moved back with the art.
  office({
    id: 'bookshelf.one',
    rot: 4,
    face0: 'sw',
    flip: 'mirror',
    max: 8,
    movable: true,
    height: 54,
    surface: {
      z: 36.5,
      slots: [
        [0.175, 0.25],
        [0.725, 0.22],
      ],
    },
    asset: 'office.bookshelf-one',
  }),
  // the poster, the square clock and an EXIT sign along the back wall
  office({
    id: 'wall.decor',
    rot: 1,
    face0: null,
    movable: true,
    max: 4,
    size: [5, 1],
    mask: ['#####'],
    layer: 'mount',
    block: 'none',
    flip: 'kit',
    height: 54,
    mount: [24, 54],
    asset: 'office.walldecor',
  }),
  // the striped rug: 3 x 2 tiles flat on the floor, walked over
  office({
    id: 'rug',
    rot: 2,
    face0: null,
    flip: 'mirror',
    max: 6,
    movable: true,
    size: [3, 2],
    mask: ['###', '###'],
    layer: 'flat',
    block: 'none',
    asset: 'office.rug',
  }),

  // ---- new ----
  // a desk lamp on a desk or a table: after dark its shade (z 14 over its host) lights a 32 px pool
  office({
    id: 'lamp.desk',
    rot: 4,
    face0: 'sw',
    flip: 'mirror',
    max: 20,
    maxBy: { xs: 5, s: 10, l: 24 },
    movable: true,
    layer: 'top',
    // on a desk on the lawn too: drawn off the floor's lift there (office-draw-paint.js painted)
    ground: 'both',
    block: 'none',
    height: 16,
    limit: 'lamp',
    light: { z: 14, r: 16 },
    asset: 'office.desk-lamp',
  }),
  // a zone's name sign on a post, in the zone's colour (its project's, phase 3)
  office({
    id: 'sign.zone',
    rot: 2,
    face0: null,
    max: 8,
    movable: true,
    ground: 'both',
    height: 28,
    asset: 'office.zone-sign',
  }),
];
Catalog.register(OFFICE_DEFS);
