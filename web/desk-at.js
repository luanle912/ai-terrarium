// Where a point of a desk is (GĐ5 Q15): (a, b) from the desk's anchor (gx, gy) as today's numbers say it (the seat at
// 1, 1.45, the chair's row at y + 1, the places beside it), x and y swapped round the anchor when the desk is flipped
// (d.f: drawn as its mirror image, its chair on its +x side), as its footprint and seat are (Catalog.footprint,
// web/build-spots.js). Pure: numbers only, nothing made (deskPt makes the pair).
export const deskX = (d, a, b) => d.gx + (d.f ? b : a);
export const deskY = (d, a, b) => d.gy + (d.f ? a : b);
export const deskPt = (d, a, b) => [deskX(d, a, b), deskY(d, a, b)];
// The seat's point (where its sitter is drawn) of today's desk
export const SEAT = Object.freeze([1, 1.45]);
