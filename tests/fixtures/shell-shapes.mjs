// Small shells for the shell's and the zones' tests (docs/plans/2026-11-20-island-builder-gd3-plan.md, Tasks 1 and 2):
// each the floors, walls and items of a layout document, set on the blank medium island (doc(shape) below). All on
// the old office's ground (0..27 x 0..14), clear of the land's scenery.
//   L      floors [0, 0, 8, 4] u [0, 4, 4, 8], raised, walled round: one building, six wall strips, the concave corner
//          at (4, 4)
//   U      floors [0, 0, 9, 3] u [0, 3, 3, 6] u [6, 3, 9, 6], raised, walled round: eight wall strips
//   two    two raised rooms, walled round, the second in the document first by (y, x): b0 at (10, -3), b1 at (0, 0)
//   gap2   a flat 8 x 5 room walled round with the EXIT door on its west wall (door.plain is not on the live page
//          yet), a glass partition at x = 4 open over two edges
//   gap3   the same, the partition open over three edges
//   ring   a flat 4 x 4 room walled round with no door
//   Lstairs  L with a south flight (x 1..2 at y 8) through an opening in its south wall: the way up from the lawn
//   Ldoor    L with a door on its west wall at y 5 and no stairs (a raised door nobody walks through)
//   flat2    two flat, with no walls (people walk onto it straight from the grass)
//   ringDoor ring with the EXIT door on its west wall at y 2
import { loadWeb } from '../web.mjs'

const { LayoutDefault } = loadWeb('layout-default')

// floor runs over the box [x0, y0, x1, y1] at level lv
const box = (x0, y0, x1, y1, lv = 1, st = 'wood-light') =>
  Array.from({ length: y1 - y0 }, (_, i) => ({ y: y0 + i, x: x0, n: x1 - x0, st, lv }))
const wall = (e, n, more = {}) => ({ e, n, k: 'wall', st: 'white', ...more })
// the walls round a box
const round = (x0, y0, x1, y1) => [
  wall(`${x0},${y0},n`, x1 - x0),
  wall(`${x0},${y0},w`, y1 - y0),
  wall(`${x1},${y0},w`, y1 - y0),
  wall(`${x0},${y1},n`, x1 - x0),
]
// a room 8 x 5 at the origin, a door on its west wall at y 2, a glass partition at x = 4 given as its runs
const parted = partition => ({
  floors: box(0, 0, 8, 5, 0),
  walls: [
    wall('0,0,n', 8),
    wall('0,0,w', 2),
    wall('0,2,w', 1, { open: 'door' }),
    wall('0,3,w', 2),
    wall('8,0,w', 5),
    wall('0,5,n', 8),
    ...partition.map(([e, n]) => ({ e, n, k: 'low', st: 'glass' })),
  ],
  items: [{ id: 'd1', d: 'door.exit', at: '0,2,w' }],
})

export const SHAPES = {
  L: {
    floors: [...box(0, 0, 8, 4), ...box(0, 4, 4, 8)],
    walls: [wall('0,0,n', 8), wall('0,0,w', 8), wall('8,0,w', 4), wall('4,4,n', 4), wall('4,4,w', 4), wall('0,8,n', 4)],
    items: [],
  },
  U: {
    floors: [...box(0, 0, 9, 3), ...box(0, 3, 3, 6), ...box(6, 3, 9, 6)],
    walls: [
      wall('0,0,n', 9),
      wall('0,0,w', 6),
      wall('9,0,w', 6),
      wall('3,3,n', 3),
      wall('3,3,w', 3),
      wall('6,3,w', 3),
      wall('0,6,n', 3),
      wall('6,6,n', 3),
    ],
    items: [],
  },
  two: {
    floors: [...box(0, 0, 4, 3), ...box(10, -3, 13, 0)],
    walls: [...round(0, 0, 4, 3), ...round(10, -3, 13, 0)],
    items: [],
  },
  gap2: parted([
    ['4,0,w', 2],
    ['4,4,w', 1],
  ]),
  gap3: parted([
    ['4,0,w', 1],
    ['4,4,w', 1],
  ]),
  ring: { floors: box(0, 0, 4, 4, 0), walls: round(0, 0, 4, 4), items: [] },
}
SHAPES.Lstairs = {
  ...SHAPES.L,
  walls: [...SHAPES.L.walls.filter(w => w.e !== '0,8,n'), wall('0,8,n', 1), wall('3,8,n', 1)],
  items: [{ id: 'stairs.south', d: 'stairs', x: 1, y: 8, f: 1 }],
}
SHAPES.Ldoor = {
  ...SHAPES.L,
  walls: [
    ...SHAPES.L.walls.filter(w => w.e !== '0,0,w'),
    wall('0,0,w', 5),
    wall('0,5,w', 1, { open: 'door' }),
    wall('0,6,w', 2),
  ],
  items: [{ id: 'exit', d: 'door.exit', at: '0,5,w' }],
}
SHAPES.flat2 = { floors: [...box(0, 0, 4, 3, 0), ...box(10, -3, 13, 0, 0)], walls: [], items: [] }
SHAPES.ringDoor = {
  ...SHAPES.ring,
  walls: [...SHAPES.ring.walls.filter(w => w.e !== '0,0,w'), wall('0,0,w', 2), wall('0,2,w', 1, { open: 'door' }),
    wall('0,3,w', 1)],
  items: [{ id: 'exit', d: 'door.exit', at: '0,2,w' }],
}

// A shape as a whole layout document: the blank medium island with the shape's floors, walls and items (copies).
export const doc = shape => ({ ...LayoutDefault.blank('m'), ...structuredClone(shape) })
