// Phase 1's strip right behind the office's walls (web/office-scene.js behindWalls, retired in phase 2, Task 3: the
// draw graph orders what stands there, web/build-order.js): x, y a cell within `reach` tiles behind the left or the
// back wall (the restroom block's back wall goes on to BACK_X1), in a screen column the wall covers. The layout still
// keeps that strip what it was (no dog place, no landmark in it), so the tests that froze it read it here, from the
// scene module S (its live bindings).
export const behindWallsOf = S => (x, y, reach = S.WALL_REACH) =>
  (x < 0 && x >= -reach && y - x >= -1 && y - x <= S.H + 1) ||
  (y < 0 && y >= -reach && x - y >= -1 && x - y <= S.BACK_X1 + 1)
