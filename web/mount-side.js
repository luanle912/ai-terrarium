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

// Where a hung piece's art lies on its edge (GĐ5 R8: "đồng hồ lệch"). A hung piece takes its span, spanOf(def, u):
// [u, u + spanLen(def)) along its edges from its edge's start (the rules' band, web/layout-rules-shell.js; its pick box
// and outline, web/edit-pick.js; its shadow while it is put up, web/edit-overlay-shell.js), and its art is drawn
// centred on that span: a painter draws from the point artU(id, u, side) along the edge.
// A hung piece's span length: a door its one edge, any other piece its longest side (one function for every reader).
export const spanLen = def => (def.id.startsWith('door.') ? 1 : Math.max(def.size[0], def.size[1]));
// The art of each hung piece whose painter does not centre it on its span by itself: [its span's length, where its art
// starts and where it ends along the edge from the point its painter draws from], in cells. The painters draw from
// these numbers: the clock's face rim (web/office-draw-fixtures.js drawOfficeClock), the books' board (web/shell-art.js
// booksOf), the wall decor's poster and EXIT sign (web/decor-wall.js F.walldecor), the EXIT door's leaf and mat
// (decor-wall.js F.door, doorBack, from its kit OFFICE_PLACES.exitLeaf back) and the usage board's frame (its 78 px
// and its mount's 2 px, web/decor-boards.js). tests/hung-place.test.mjs measures each against its art.
export const ART = Object.freeze({
  clock: Object.freeze([1, -0.5, 0.5]),
  'wall.books': Object.freeze([3, 0, 2.4]),
  'wall.decor': Object.freeze([5, 0.125, 4.6875]),
  'door.exit': Object.freeze([1, -0.6, 0.6]),
  'usage-board': Object.freeze([5, -0.125, 4.875]),
});
// The pieces whose art stays where it is drawn and whose span moves onto it instead (GĐ5 R8 fix round 1, the PO: the
// usage board, the default's own, no pixel changed): its span starts where its art does, 2 px before u.
const AT_ART = new Set(['usage-board']);
// How far past u each one's art is drawn from so it is centred on its span: half what its span has over its art, less
// where its art starts, to a 32nd of a cell (dyadic: the default's u + it is today's number exactly). The clock's face
// is centred on its point: half an edge; the books' board 2.4 cells long: 0.3125; the wall decor: 1.5 px; the EXIT
// door's leaf, centred on its point: half an edge. The default lays its clock and books out with u less this
// (web/layout-placements.js), so they draw as they did; its EXIT door moves onto its opening (the PO's ruling).
const r32 = v => Math.round(v * 32) / 32;
export const MOUNT_ART = Object.freeze(
  Object.fromEntries(
    Object.entries(ART)
      .filter(([id]) => !AT_ART.has(id))
      .map(([id, [len, a0, a1]]) => [id, r32((len - (a1 - a0)) / 2 - a0)]),
  ),
);
// On a side a piece does not hang on (sideOk below: a wall decor saved on a left wall) its art is drawn as it was,
// from u.
export const artU = (id, u, side) => (side && !sideOk(id, side) ? u : u + (MOUNT_ART[id] || 0));
// [a0, a1): a hung piece's span along its edge from its edge's start, u along it (the usage board's from its art).
// spanStart(def, u) its a0 alone, nothing made (the rules' bands)
export const spanStart = (def, u = 0) => u + (AT_ART.has(def.id) ? ART[def.id][1] : 0);
export function spanOf(def, u = 0) {
  const a0 = spanStart(def, u);
  return [a0, a0 + spanLen(def)];
}
// The pieces that hang on one side only (GĐ5 R8, the PO's ruling): the wall decor's art has letters, so it cannot be
// mirrored onto a left wall; it hangs on back ('n') walls only (LayoutOps.addMount, moveMount refuse the other;
// LayoutRules: a ghost there is refused, a document saved so warned, warn.mountSide; the Build ghost snaps to back
// walls only, web/edit-pick.js screenToWallEdge).
export const ONE_SIDE = Object.freeze({ 'wall.decor': 'n' });
export const sideOk = (id, side) => !ONE_SIDE[id] || ONE_SIDE[id] === side;
