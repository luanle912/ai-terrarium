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
// Where along its first edge a hung piece put up or moved by the builder hangs (u, 0..1: web/layout-ops-shell.js
// addMount, moveMount), so its art sits on the edges its band takes (GĐ5 FW5 R4, the contact sheets): [on its own
// side, on the other one]. The clock's face is drawn round its point, half an edge in; the window's frame on the back
// wall and the books' row start a little short of the edge's start. The rest hang from the edge's start (0). The
// default's pieces keep their own u (layout-default.js).
export const MOUNT_U = Object.freeze({
  clock: Object.freeze([0.5, 0.5]),
  'wall.window': Object.freeze([0.25, 0]),
  'wall.books': Object.freeze([0.4, 0.4]),
});
// u for a piece of id hung on an edge at ('x,y,side')
export const mountU = (id, at) => {
  const u = MOUNT_U[id];
  return u ? u[typeof at === 'string' && at.endsWith(',' + mountSide(id)) ? 0 : 1] : 0;
};
