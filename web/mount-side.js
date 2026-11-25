// The side of its edge a hung piece (layer 'mount') takes unflipped: the left wall's ('w', the line x = const) for the
// EXIT door, the clock, the usage board, the glass ledges and the books, the back wall's ('n') for the rest (the
// windows, anything later); flipped, the other one. One table for the default's layout (web/layout-default.js MOUNT)
// and the painters (web/office-draw-paint.js hung; web/item-paint.js's mapping). Pure.
export const MOUNT_SIDE = Object.freeze({
  'wall.window': 'n',
  'door.exit': 'w',
  clock: 'w',
  'usage-board': 'w',
  'wall.ledges': 'w',
  'wall.books': 'w',
});
export const mountSide = id => MOUNT_SIDE[id] || 'n';

// Where a hung piece's art lies on its edge (GĐ5 R8: "đồng hồ lệch"). A hung piece takes [u, u + its length) along its
// edges from its edge's start (the rules' band, web/layout-rules-shell.js; its pick box, web/edit-pick.js; its shadow
// while it is put up, web/edit-overlay-shell.js), and its art is drawn centred on that span: a painter draws from the
// point artU(id, u) along the edge, which is u plus how far past its own origin each one's art would start off-centre
// (the clock's face is centred on its point: half an edge; the row of books' 2.4 cells start at it, 0.3 short of the
// middle of its three: 0.3125, dyadic, so the default's u + it is today's number exactly; the wall decor's poster,
// clock and EXIT sign, 1.5 px). Every other piece's art is centred on its span from u as drawn. The default lays its
// pieces out with u minus this (web/layout-placements.js), so it draws as it did. On a side a piece does not hang on
// (sideOk below: a wall decor saved on a left wall) its art is drawn as it was, from u. Pure.
export const MOUNT_ART = Object.freeze({ clock: 0.5, 'wall.books': 0.3125, 'wall.decor': 0.09375 });
export const artU = (id, u, side) => (side && !sideOk(id, side) ? u : u + (MOUNT_ART[id] || 0));
// The pieces that hang on one side only (GĐ5 R8, the PO's ruling): the wall decor's art has letters, so it cannot be
// mirrored onto a left wall; it hangs on back ('n') walls only (LayoutOps.addMount, moveMount refuse the other;
// LayoutRules: a ghost there is refused, a document saved so warned, warn.mountSide).
export const ONE_SIDE = Object.freeze({ 'wall.decor': 'n' });
export const sideOk = (id, side) => !ONE_SIDE[id] || ONE_SIDE[id] === side;
