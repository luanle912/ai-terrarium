// A catalogue definition with every field of spec §3.1 (docs/specs/2026-11-20-island-builder-design.md) filled in,
// so the definition files (web/catalog-*.js) list only what differs. Pure data, no imports.
// Conventions of the files:
//   anchor     the top-left cell of `size`; a definition's mask, spots and seats are relative to it. Pantry pieces
//              stand off the grid today: their anchor is the floor of their position, the rest a nudge (spec 12.1).
//   mask       '#' solid, 's' kept free (a chair row, a walk inside a block), '.' not part of the footprint
//   height     px up from the floor, read roughly off the drawing; picking, hanging and hiding use it in later phases
//   flip       'none' unless today's code already draws the thing both ways round ('kit')
//   parts      for layer 'block': [x, y, w, h] rectangles from the item's position (anchor + nudge), for the drawing
//              order (spec 4.2)
//   entrances  for layer 'block': the cells relative to the anchor that people come in by
export const item = o => ({
  name: 'catalog.' + o.id,
  size: [1, 1],
  mask: ['#'],
  ground: 'grass',
  layer: 'stand',
  block: 'mask',
  height: 0,
  surface: null,
  flip: 'none',
  colors: [],
  limit: 'total',
  spots: [],
  seats: [],
  props: [],
  light: null,
  label: null,
  asset: null,
  event: null,
  parts: null,
  entrances: null,
  rules: [],
  movable: false,
  ...o,
});
