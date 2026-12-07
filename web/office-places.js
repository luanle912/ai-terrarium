// Where today's office fixtures stand, as plain numbers (scene cells; z px up from the floor): the windows along the
// back wall (x), the pots (x, y: a pot stands on the middle of its cell), the clock and the shelf ([x, y, z]) and the
// EXIT door's kit ([x, y]) with exitLeaf, how far along the wall from the kit the middle of the door's leaf stands
// (F.door, web/decor-wall.js, draws the leaf from 0.9 to 2.1 past the kit: today's leaf straddles y 7, the way out);
// since GĐ3 Task 6 also the left wall's fixed pieces (where along it the glass ledges and the row of books start,
// y), the aisles' dashed lines ([x0, y0, x1, y1] on the floor: down the corridor between the zones, across between the
// back and the front zones, beside the pantry's planter) and the word painted in the pantry ({ text, at: [x, y] }).
// Pure, so web/office-instances.js (the labels' lists the drawing reads), the door's painter and the default layout
// (web/layout-placements.js, which the server loads) read the one copy.
export const OFFICE_PLACES = Object.freeze({
  windows: Object.freeze([1.6, 4.8, 11.6, 14.8]),
  pots: Object.freeze([Object.freeze([8.5, 13.5]), Object.freeze([19.5, 13.5]), Object.freeze([19.5, 0.5])]),
  clock: Object.freeze([0, 12.8, 42]),
  shelf: Object.freeze([9.05, 0.05, 0]),
  exit: Object.freeze([0, 5.5]),
  exitLeaf: 1.5,
  ledges: 1.3,
  books: 9.6,
  aisles: Object.freeze([
    Object.freeze([9.5, 0, 9.5, 14]),
    Object.freeze([0, 7, 20, 7]),
    Object.freeze([19.5, 0, 19.5, 14]),
  ]),
  word: Object.freeze({ text: 'PANTRY', at: Object.freeze([21.3, 13.2]) }),
});
