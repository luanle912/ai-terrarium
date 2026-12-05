// A catalogue definition with every field of spec §3.1 (docs/specs/2026-11-20-island-builder-design.md) filled in,
// so the definition files (web/catalog-*.js) list only what differs. Pure data, no imports.
// Conventions of the files:
//   anchor     the top-left cell of `size`, a whole cell; the mask and spot and seat tiles are relative to it
//   nudge      a placement's nudge is today's off-grid offset; the editor clears it on first move (spec 12.1). Masks
//              are tight (the cells taken on the grid), so the nudge is the placement's, never the definition's.
//   spots      tile: the cell, relative to the anchor; it may lie in the footprint or the one-cell ring round it.
//              pt: where the person stands, relative to the art's origin (anchor + nudge), so it moves with the art.
//              late (a number, GĐ5 Task 6): a spot hand-placed in today's island past its piece (the arcades', the
//              sofa's), given after every item's spots, by late then document order, and only where a person may
//              stand (no ghost spot on a cell something now takes); its tile may lie beyond the ring. pts: the pt per
//              piece of the definition (its number in document order, cycling), today's hand tuning.
//   mask       '#' solid, 's' kept free (a chair row, a walk inside a block), '.' not part of the footprint
//   height     px up from the floor, read roughly off the drawing; picking, hanging and hiding use it in later phases
//   flip       'none' unless today's code already draws the thing both ways round ('kit'), or it is drawn flipped as
//              its mirror image ('mirror', GĐ5 Q15: the same painter in scale(-1, 1) round its art origin's screen
//              column, which is x and y swapped round the anchor; only a piece whose painter draws no letters)
//   parts      for layer 'block' (and the big tree: its trunk's column): [x, y, w, h] rectangles from the art's origin
//              (anchor + nudge), for the drawing order (spec 4.2)
//   entrances  for layer 'block': the cells relative to the anchor that people come in by
//   max        how many of it one island may hold (the product's per-item cap, besides its limit group's and the
//              total: LayoutRules limit.item); every placeable definition sets it (Catalog.problems), the internal
//              group none
//   maxBy      optional { xs, s, l }: the max on the extra-small, small and large island (maxOf(def, size));
//              required when max equals its limit group's cap, and for bench and rock (GĐ4a Q3)
//   mount      for layer 'mount' (a piece hung on a wall's edge): [z0, z1], the px up from the floor it takes on the
//              wall (GĐ3 Task 6), read roughly off the drawing as height is; null for the rest
//   onCells    for layer 'mount': the piece stands on cells (x, y, nudge) instead of hanging on an edge (at), and
//              needs no wall behind it (the pantry's wall cabinet and neon sign: the town hangs them off low glass
//              and in the room); every other mount piece hangs on an edge (LayoutRules fit.mount)
//   overhang   how far (in screen columns x - y, 16 px each) the art reaches past its footprint's columns; required
//              when that is more than half a cell (spec 4.2): the draw order (web/build-order.js) widens the node by it
//   rules      what more its place asks: 'touches-water', 'floor-edge', 'attach-floor', 'off-path' (not on a path's
//              cell: the snowman)
//   when       null all year; else the events and seasons it stands in (R6: the snowman's ['christmas', 'winter']),
//              out of them kept hidden in the document as an event's piece is out of its event (Catalog.shownIn)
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
  rot: o.flip === 'kit' ? 2 : o.flip === 'mirror' ? 4 : 1,
  face0: null,
  colors: [],
  limit: 'total',
  spots: [],
  seats: [],
  props: [],
  light: null,
  label: null,
  asset: null,
  event: null,
  when: null,
  parts: null,
  entrances: null,
  overhang: 0,
  mount: null,
  onCells: false,
  max: null,
  rules: [],
  movable: false,
  ...o,
});
