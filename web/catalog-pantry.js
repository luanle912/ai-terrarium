// The catalogue's pantry group: one definition per piece of PantryItems (web/pantry-items.js), id pantry.<name>.
// Today's pieces stand off the grid (LAYOUT positions from x = 20): the anchor is the floor of the position and the
// rest a nudge (spec 12.1), so a mask covers the cells the piece overlaps from that anchor, and a spot's tile and pt
// are measured from the anchor too. Each piece's art is its own draw (I.<name>.draw).
import { Catalog } from './catalog.js';
import { item } from './catalog-item.js';

const def = (name, o) =>
  item({ group: 'pantry', ground: 'floor', label: 'pantry.item', ...o, id: 'pantry.' + name, asset: 'pantry.' + name });
// A spot at the counter's front row (people stand facing the wall, their backs to the viewer).
const counter = (act, x, ptx, prop) => ({ act, tile: [x, 1], pt: [ptx, 1], front: false, prop });
const free = { block: 'none' };

export const PANTRY_DEFS = [
  // ---- the kitchen wall: with the blocker at x 26, the counter's seven blocked cells along row 0 ----
  // The counter's base pieces are blocks: their parts give the drawing order their real extent (spec 4.2).
  def('fridge', {
    size: [2, 2],
    mask: ['#.', '..'],
    layer: 'block',
    parts: [[0, 0, 0.82, 0.76]],
    height: 44,
    spots: [counter('fridge', 1, 0.8, 'fridge')],
    props: ['fridge'],
  }),
  def('cabinet', { size: [2, 1], mask: ['##'], layer: 'block', parts: [[0, 0, 1.8, 0.8]], height: 14 }),
  // the drinks cooler starts 0.95 into its anchor cell: it blocks the next one
  def('drinkfridge', {
    size: [2, 2],
    mask: ['.#', '..'],
    layer: 'block',
    parts: [[0, 0, 1, 0.8]],
    height: 14,
    spots: [counter('snack', 1, 1.2, 'drinkfridge')],
    props: ['drinkfridge'],
  }),
  // on the counter top (z 14): they take no floor of their own
  def('espresso', {
    size: [2, 2],
    mask: ['##', '..'],
    layer: 'top',
    ...free,
    height: 16,
    spots: [counter('coffee', 0, 0.7, 'espresso')],
    props: ['espresso'],
  }),
  def('grinder', {
    size: [2, 2],
    mask: ['##', '..'],
    layer: 'top',
    ...free,
    height: 12,
    spots: [counter('coffee', 0, 0.5, 'grinder')],
    props: ['grinder'],
  }),
  def('sink', {
    size: [2, 2],
    mask: ['##', '..'],
    layer: 'top',
    ...free,
    height: 10,
    spots: [counter('water', 0, 0.4, 'sink')],
    props: ['sink'],
  }),
  // two hosts: it straddles the second cabinet and the drinks cooler
  def('microwave', {
    size: [2, 2],
    mask: ['##', '..'],
    layer: 'top',
    ...free,
    height: 12,
    spots: [counter('microwave', 0, 0.9, 'microwave')],
    props: ['microwave'],
  }),
  def('wallcab', { size: [3, 1], mask: ['###'], layer: 'mount', ...free, height: 50 }),
  def('neon', { size: [4, 1], mask: ['####'], layer: 'mount', ...free, height: 54 }),

  // ---- the kitchen island: 4 x 2 blocked cells, the stools' row in front of it, four places at the bar ----
  def('island', {
    size: [5, 3],
    mask: ['.####', '.####', '.....'],
    layer: 'block',
    parts: [[0, 0, 3.5, 0.95]],
    height: 16,
    spots: [1.1, 1.9, 2.7, 3.5].map((ptx, i) => ({
      act: 'table',
      tile: [i, 2],
      pt: [ptx, 1.95],
      stool: 2,
      front: false,
      prop: 'island',
    })),
    props: ['island'],
  }),
  def('stool', { ...free, height: 10 }),
  def('pendant', { layer: 'ceiling', ...free, height: 40 }),

  // ---- the lounge: nothing here blocks today ----
  def('sofa', { size: [4, 2], mask: ['####', '####'], ...free, height: 16 }),
  def('coffeetable', { size: [2, 1], mask: ['##'], ...free, height: 8 }),
  def('armchair', { size: [2, 2], mask: ['##', '##'], ...free, height: 16 }),
  def('floorlamp', { ...free, height: 34 }),
  def('rug', { size: [5, 4], mask: ['#####', '#####', '#####', '#####'], layer: 'flat', ...free }),

  // ---- the booth and the game corner ----
  def('booth', { size: [2, 5], mask: ['##', '##', '##', '##', '##'], ...free, height: 18 }),
  // their lights are numbered per piece in LAYOUT order (cafe0.., arcade0..: PropUse.layoutProps)
  def('cafetable', { size: [2, 2], mask: ['##', '##'], ...free, height: 12, props: ['cafe'] }),
  def('arcade', { size: [2, 2], mask: ['##', '##'], ...free, height: 34, props: ['arcade'] }),
  // one player at each end, on the row in front of the table
  def('foosball', {
    size: [2, 3],
    mask: ['##', '##', '..'],
    ...free,
    height: 12,
    spots: [
      { act: 'foosball', tile: [0, 2], pt: [0.6, 1], front: true, prop: 'foosball' },
      { act: 'foosball', tile: [1, 2], pt: [1.4, 1.3], front: true, prop: 'foosball' },
    ],
    props: ['foosball'],
  }),

  // ---- plants ----
  def('planter', { size: [1, 3], mask: ['#', '#', '#'], ...free, height: 28, limit: 'plant' }),
  def('potplant', { ...free, height: 20, limit: 'plant' }),
];
Catalog.register(PANTRY_DEFS);
