// The catalogue's pantry group: one definition per piece of PantryItems (web/pantry-items.js), id pantry.<name>.
// Masks are tight: the cells the piece takes on the grid. Today's pieces stand off the grid (LAYOUT positions from
// x = 20); that offset is the placement's nudge, not the definition's (tests/catalog-placements.mjs), and a spot's pt
// is measured from the art's origin (anchor + nudge) so the spot moves with the art. Each piece's art is its own draw
// (I.<name>.draw).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

// Movable since phase 2 (Task 3): the draw graph orders the pieces (web/build-order.js), not PantryItems.depths.
// A piece flips as its mirror image (GĐ5 Q15: its painter draws no letters), but what hangs (layer mount) never does.
const def = (name, o) =>
  item({
    group: 'pantry',
    ground: 'floor',
    label: 'pantry.item',
    movable: true,
    flip: o.layer === 'mount' ? 'none' : 'mirror',
    ...o,
    id: 'pantry.' + name,
    asset: 'pantry.' + name,
  });
// A spot on the row in front of the kitchen counter (people stand facing the wall, their backs to the viewer).
const counter = (act, x, ptx, pty, prop) => ({ act, tile: [x, 1], pt: [ptx, pty], front: false, prop });
const free = { block: 'none' };
// The late spots' order (catalog-item.js spots late): the game corner's, then the lounge's, as today's list had them.
const GAME = 1,
  LOUNGE = 2;

export const PANTRY_DEFS = [
  // ---- the kitchen wall: with the blocker at x 26, the counter's seven blocked cells along row 0 ----
  // The counter's base pieces are blocks: their parts give the drawing order their real extent (spec 4.2).
  def('fridge', {
    rot: 4,
    face0: 'sw',
    max: 3,
    layer: 'block',
    parts: [[0, 0, 0.82, 0.76]],
    height: 44,
    spots: [counter('fridge', 1, 0.35, 0.95, 'fridge')],
    props: ['fridge'],
  }),
  // its top at z 14 (the rz of the counter pieces in PantryItems.LAYOUT): two slots, where today's espresso machine
  // and grinder stand on the first cabinet (from its art's origin)
  def('cabinet', {
    rot: 4,
    face0: 'sw',
    max: 8,
    size: [2, 1],
    mask: ['##'],
    layer: 'block',
    parts: [[0, 0, 1.8, 0.8]],
    height: 14,
    surface: {
      z: 14,
      slots: [
        [0.15, 0.07],
        [0.9, 0.13],
      ],
    },
  }),
  def('drinkfridge', {
    rot: 4,
    face0: 'sw',
    max: 3,
    layer: 'block',
    parts: [[0, 0, 1, 0.8]],
    height: 14,
    spots: [counter('snack', 0, 0.25, 0.95, 'drinkfridge')],
    props: ['drinkfridge'],
  }),
  // on the counter top (z 14): they take no floor of their own
  def('espresso', {
    rot: 4,
    face0: 'sw',
    max: 3,
    layer: 'top',
    ...free,
    height: 16,
    spots: [counter('coffee', -1, 0.2, 0.88, 'espresso')],
    props: ['espresso'],
  }),
  def('grinder', {
    rot: 4,
    face0: 'sw',
    max: 3,
    layer: 'top',
    ...free,
    height: 12,
    spots: [counter('coffee', 0, 0.25, 0.82, 'grinder')],
    props: ['grinder'],
  }),
  def('sink', {
    rot: 4,
    face0: 'sw',
    max: 2,
    size: [2, 1],
    mask: ['##'],
    layer: 'top',
    ...free,
    height: 10,
    spots: [counter('water', 0, 0.2, 0.88, 'sink')],
    props: ['sink'],
  }),
  // two hosts: it straddles the second cabinet and the drinks cooler
  def('microwave', {
    rot: 4,
    face0: 'sw',
    max: 3,
    layer: 'top',
    ...free,
    height: 12,
    spots: [counter('microwave', -1, 0.25, 0.88, 'microwave')],
    props: ['microwave'],
  }),
  def('wallcab', {
    rot: 2,
    face0: null,
    flip: 'kit',
    max: 4,
    size: [2, 1],
    mask: ['##'],
    layer: 'mount',
    ...free,
    height: 50,
    mount: [30, 50],
    onCells: true,
  }),
  def('neon', {
    rot: 2,
    face0: null,
    flip: 'kit',
    max: 2,
    size: [3, 1],
    mask: ['###'],
    layer: 'mount',
    ...free,
    height: 54,
    // its band from the tube's foot (32.5 px) to the sign's top, so the tube is picked too (GĐ3 Task 15)
    mount: [32, 54],
    onCells: true,
  }),

  // ---- the kitchen island: 4 x 2 blocked cells (its top and the stools' row), four places at the bar in front ----
  // its top: the white slab 13..15 px up over 3.5 x 0.95 tiles (pantry-kitchen.js I.island); nothing stands on it
  // today, so two slots a third of the way in from each end
  def('island', {
    rot: 4,
    face0: 'sw',
    max: 2,
    size: [4, 2],
    mask: ['####', '####'],
    layer: 'block',
    parts: [[0, 0, 3.5, 0.95]],
    height: 16,
    surface: {
      z: 15,
      slots: [
        [1.15, 0.45],
        [2.35, 0.45],
      ],
    },
    spots: [0.55, 1.35, 2.15, 2.95].map((ptx, i) => ({
      act: 'table',
      tile: [i - 1, 2],
      pt: [ptx, 1.55],
      stool: 2,
      front: false,
      prop: 'island',
    })),
    props: ['island'],
  }),
  def('stool', { rot: 1, face0: null, flip: 'none', max: 16, ...free, height: 10 }),
  // the pendant lamp: after dark its shade (z 32) casts a cone of light about 32 px wide down to the counter
  def('pendant', {
    rot: 1,
    face0: null,
    flip: 'none',
    max: 8,
    layer: 'ceiling',
    ...free,
    height: 40,
    light: { z: 32, r: 16 },
  }),

  // ---- the lounge: the sofa's back row blocks today, nothing else here does ----
  // the sofa's velvet (pantry-lounge.js I.sofa), today's first
  // The lounge's spots (GĐ5 Task 6: today's hand-placed numbers, once LayoutDefault.FREE_SPOTS, now the sofa's):
  // standing about on the rug, stretching beside the sofa, by the game corner's pot plant. Late (catalog-item.js).
  def('sofa', {
    rot: 4,
    face0: 'sw',
    max: 6,
    size: [3, 1],
    mask: ['###'],
    height: 16,
    colors: [['#2f8f8a', '#8e4ec6', '#c4644b']],
    spots: [
      { act: 'phone', tile: [1, 3], pt: [0.9, 1.75], front: true, late: LOUNGE },
      { act: 'phone', tile: [3, 3], pt: [3.4, 1.75], front: true, late: LOUNGE },
      { act: 'stretch', tile: [-1, 1], pt: [0.2, 0.45], front: true, late: LOUNGE },
      { act: 'phone', tile: [0, 8], pt: [1.4, 7.65], front: true, late: LOUNGE },
    ],
  }),
  def('coffeetable', { rot: 2, face0: null, max: 4, size: [2, 1], mask: ['##'], ...free, height: 8 }),
  def('armchair', { rot: 4, face0: 'nw', max: 6, ...free, height: 16 }),
  // the floor lamp: after dark its shade (z 34) glows and a 48 px pool of light lies round its foot
  def('floorlamp', {
    rot: 1,
    face0: null,
    flip: 'none',
    max: 4,
    ...free,
    height: 34,
    light: { z: 34, r: 24 },
  }),
  def('rug', {
    rot: 2,
    face0: null,
    max: 2,
    size: [5, 4],
    mask: ['#####', '#####', '#####', '#####'],
    layer: 'flat',
    ...free,
  }),

  // ---- the booth and the game corner ----
  def('booth', { rot: 4, face0: 'se', max: 6, size: [1, 4], mask: ['#', '#', '#', '#'], ...free, height: 18 }),
  // their lights are numbered per piece in LAYOUT order (cafe0.., arcade0..: BuildSpots.props), so a spot's prop
  // takes the piece's number. A cafe table's guest sits at its far end, inside the footprint.
  def('cafetable', {
    rot: 4,
    face0: 'nw',
    max: 8,
    size: [2, 1],
    mask: ['##'],
    ...free,
    height: 12,
    spots: [{ act: 'meal', tile: [1, 0], pt: [0.85, 0.35], stool: 1, front: false, prop: 'cafe', host: true }],
    props: ['cafe'],
  }),
  // the player in front of the cabinet, tuned by hand per piece today (+.3 and +.2 past each cabinet: pts, by the
  // piece's number in document order); late, the game corner's before the lounge's (GĐ5 Task 6)
  def('arcade', {
    rot: 4,
    face0: 'sw',
    max: 4,
    ...free,
    height: 34,
    spots: [
      {
        act: 'arcade',
        tile: [0, 1],
        pt: [0.3, 0.9],
        pts: [
          [0.3, 0.9],
          [0.2, 0.9],
        ],
        front: false,
        prop: 'arcade',
        late: GAME,
      },
    ],
    props: ['arcade'],
  }),
  // one player at each end, on the row in front of the table
  def('foosball', {
    rot: 4,
    face0: 'sw',
    max: 2,
    size: [2, 1],
    mask: ['##'],
    ...free,
    height: 12,
    spots: [
      { act: 'foosball', tile: [0, 1], pt: [0.2, 0.25], front: true, prop: 'foosball' },
      { act: 'foosball', tile: [1, 1], pt: [1, 0.55], front: true, prop: 'foosball' },
    ],
    props: ['foosball'],
  }),

  // ---- plants ----
  def('planter', {
    rot: 2,
    face0: null,
    max: 8,
    size: [1, 3],
    mask: ['#', '#', '#'],
    ...free,
    height: 28,
    limit: 'plant',
  }),
  def('potplant', { rot: 1, face0: null, flip: 'none', max: 12, ...free, height: 20, limit: 'plant' }),

  // ---- the furniture kit's pantry pieces the live game never draws (assets-cat-office.js), and the new tables ----
  // (movable since GĐ2 Task 6: drawn by their painters, web/office-draw-paint.js; move-kinds.mjs kind kit)
  ...[
    // the coffee counter: 2 x 0.8 tiles against the back wall, its machine and grinder on top; the counter's top
    // (13.5 px, decor-furniture.js F.coffee) is free past the machine, two slots there
    {
      id: 'coffee-bar',
      rot: 4,
      face0: 'sw',
      max: 2,
      size: [2, 1],
      mask: ['##'],
      height: 28,
      surface: {
        z: 13.5,
        slots: [
          [1.1, 0.4],
          [1.6, 0.4],
        ],
      },
      asset: 'office.coffee',
    },
    { id: 'fridge', rot: 4, face0: 'sw', max: 3, height: 42, asset: 'office.fridge' },
    { id: 'cooler', rot: 4, face0: 'sw', max: 3, height: 36, asset: 'office.cooler' },
    // (its front says SNACK: never a mirror image, Q15)
    { id: 'vending', rot: 4, face0: 'sw', max: 2, height: 46, flip: 'none', asset: 'office.vending' },
    // the island bar the inventory offers (GĐ5 FW5 B16): the kitchen island's art (I.island, 3.5 x 0.95 tiles) on one
    // row of four cells, a quarter cell in from each end (its painter, pantry-items.js), its seats on the row in
    // front. The old one's art lay on the back row of its 4 x 2, half a cell up-left of the middle; it stays for the
    // default (its own, nudged) and the documents that hold one. Not a pantry.<name>: drawn by its painter, as the
    // kit's pieces are (the scene's pantry loop draws PantryItems' own pieces only).
    {
      id: 'island-bar',
      rot: 4,
      face0: 'sw',
      max: 2,
      size: [4, 1],
      mask: ['####'],
      layer: 'block',
      parts: [[0.25, 0, 3.5, 0.95]],
      height: 16,
      surface: {
        z: 15,
        slots: [
          [1.4, 0.45],
          [2.6, 0.45],
        ],
      },
      spots: [0.8, 1.6, 2.4, 3.2].map((ptx, i) => ({
        act: 'table',
        tile: [i, 1],
        pt: [ptx, 1.55],
        stool: 2,
        front: false,
        prop: 'island',
      })),
      props: ['island'],
      asset: 'pantry.island-bar',
    },
    // the round pantry table and its four stools: two things stand on its top, round its middle
    {
      id: 'table.pantry',
      rot: 1,
      face0: null,
      flip: 'none',
      max: 4,
      size: [2, 2],
      mask: ['##', '##'],
      height: 12,
      surface: {
        z: 11.5,
        slots: [
          [0.8, 0.9],
          [1.2, 1.1],
        ],
      },
      asset: 'office.table',
    },
    // a dining table for four: 2 x 1 tiles, a chair at each end of both long sides, four places to eat at (both sides)
    {
      id: 'table.dining',
      rot: 2,
      face0: null,
      max: 4,
      size: [2, 1],
      mask: ['##'],
      height: 12,
      surface: {
        z: 12,
        slots: [
          [0.5, 0.45],
          [1.5, 0.45],
        ],
      },
      spots: [
        { act: 'meal', tile: [0, 1], pt: [0.5, 1.15], front: false },
        { act: 'meal', tile: [1, 1], pt: [1.5, 1.15], front: false },
        { act: 'meal', tile: [0, -1], pt: [0.5, -0.15], front: true, late: LOUNGE },
        { act: 'meal', tile: [1, -1], pt: [1.5, -0.15], front: true, late: LOUNGE },
      ],
      asset: 'pantry.dining-table',
    },
  ].map(o => item({ group: 'pantry', ground: 'floor', label: 'pantry.item', movable: true, flip: 'mirror', ...o })),
];
Catalog.register(PANTRY_DEFS);
