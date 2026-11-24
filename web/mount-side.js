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
