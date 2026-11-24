// Where the office dogs may be (pure; no DOM, no canvas): the lawn cells they roam, the shortest walk over them, the
// drinking spots, the den and the cell beside the bench. Worked out once per scene (web/build-places.js); the dogs'
// behaviour is web/dog-logic.js, which re-exports all of these under DogLogic as before.
const key = (x, y) => x + ',' + y;
const N8 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

// Whether a dog on (x, y) would be drawn over something that should hide it. The office walls go down before the
// sorted sprites, so a dog in the strip right behind them, within `reach` tiles (its feet climb 16 px up the screen
// per tile, the walls rise reach × 16 px) and in a screen column the walls cover (the back wall runs on to `backX1`,
// the restroom block's end), would show through them. `tall` lists things baked into the island picture as [x, y,
// reach]: a dog up to `reach` tiles behind one, in its screen column (x − y within a tile), would be drawn over it.
function hidden(x, y, backX1, H, reach, tall) {
  if (x < 0 && x >= -reach && y - x >= -1 && y - x <= H + 1) return true;
  if (y < 0 && y >= -reach && x - y >= -1 && x - y <= backX1 + 1) return true;
  return tall.some(([tx, ty, r]) => Math.abs(tx - ty - (x - y)) <= 1 && tx + ty > x + y && tx + ty - (x + y) <= r);
}
// Lawn cells a dog may stand on: the walkable lawn minus the office, water, reserved areas and the cells where it
// would be drawn over the walls or something tall (hidden).
function roamCells(walk, { W, H, pond, avoid = [], wallReach = 4, tall = [], backX1 = W }) {
  const out = new Set();
  for (const k of walk) {
    const [x, y] = k.split(',').map(Number);
    if ((x >= 0 && y >= 0 && x < W && y < H) || pond.has(k) || hidden(x, y, backX1, H, wallReach, tall)) continue;
    if (avoid.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    out.add(k);
  }
  // Keep only the largest connected piece (same moves as path()): a cell boxed in by a tree, a rock and the cliff
  // would trap a dog that started or wandered there.
  let best = new Set();
  const seen = new Set();
  for (const k of out) {
    if (seen.has(k)) continue;
    const part = new Set([k]),
      q = [k.split(',').map(Number)];
    seen.add(k);
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of N8) {
        const c = key(x + dx, y + dy);
        if (seen.has(c) || !out.has(c)) continue;
        if (dx && dy && (!out.has(key(x + dx, y)) || !out.has(key(x, y + dy)))) continue;
        seen.add(c);
        part.add(c);
        q.push([x + dx, y + dy]);
      }
    }
    if (part.size > best.size) best = part;
  }
  return best;
}
// Shortest path over roam cells, 8 directions, never cutting the corner of a cell the dog may not enter.
function path(roam, from, to) {
  const s = key(from[0], from[1]),
    g = key(to[0], to[1]);
  if (!roam.has(g)) return [];
  const prev = new Map([[s, null]]),
    q = [[from[0], from[1]]];
  for (let i = 0; i < q.length && !prev.has(g); i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of N8) {
      const nx = x + dx,
        ny = y + dy,
        k = key(nx, ny);
      if (prev.has(k) || !roam.has(k)) continue;
      if (dx && dy && (!roam.has(key(x + dx, y)) || !roam.has(key(x, y + dy)))) continue;
      prev.set(k, key(x, y));
      q.push([nx, ny]);
    }
  }
  if (!prev.has(g)) return [];
  const out = [];
  for (let k = g; k !== null; k = prev.get(k)) out.push(k.split(',').map(Number));
  return out.reverse();
}
// `clear` holds the cells dogs may run across but never settle on (stone paths, the foot of each stair flight):
// every spot where a dog lies, sits, sleeps, sniffs or drinks is picked outside it.
// Lawn cells right at the water's edge, each with the water cell it faces.
function drinkSpots(roam, pond, clear = new Set()) {
  const out = [],
    seen = new Set();
  for (const k of pond) {
    const [px, py] = k.split(',').map(Number);
    for (const [dx, dy] of N8.slice(0, 4)) {
      const x = px + dx,
        y = py + dy,
        c = key(x, y);
      if (roam.has(c) && !clear.has(c) && !seen.has(c)) {
        seen.add(c);
        out.push({ x, y, tx: px, ty: py });
      }
    }
  }
  return out;
}
// Where the dogs curl up at night: three cells together at the foot of a tree, off the paths. Ties go to the cell
// nearer the viewer, so the trunk does not hide a sleeping dog.
function denCells(roam, tree, clear = new Set()) {
  const tx = tree[0] + 0.5,
    ty = tree[1] + 0.5,
    cells = [...roam].filter(k => !clear.has(k)).map(k => k.split(',').map(Number));
  const by = (a, b) =>
    (a[0] + 0.5 - tx) ** 2 + (a[1] + 0.5 - ty) ** 2 - ((b[0] + 0.5 - tx) ** 2 + (b[1] + 0.5 - ty) ** 2) ||
    b[0] + b[1] - (a[0] + a[1]);
  const den = [];
  while (den.length < 3) {
    const next = cells
      .filter(
        c =>
          !den.some(o => o[0] === c[0] && o[1] === c[1]) &&
          (!den.length || den.some(o => Math.max(Math.abs(o[0] - c[0]), Math.abs(o[1] - c[1])) === 1)),
      )
      .reduce((m, c) => (m === undefined || by(c, m) < 0 ? c : m), undefined); // (a stable sort's first)
    if (!next) break;
    den.push(next);
  }
  return den;
}
// The quiet cell right beside a seat (the bench at the rest corner) where a dog lies while someone sits there: off the
// paths, on the viewer's side first so the seat and the person never hide it, and never in the screen column (x − y
// within a tile) right behind where someone else stands (`people`, [x, y] points, e.g. the angler). Null when there is
// none.
function besideCell(roam, at, clear = new Set(), people = []) {
  const out = [];
  for (const [dx, dy] of N8) {
    const c = [at[0] + dx, at[1] + dy],
      cx = c[0] + 0.5,
      cy = c[1] + 0.5;
    if (!roam.has(key(c[0], c[1])) || clear.has(key(c[0], c[1]))) continue;
    if (people.some(([x, y]) => Math.abs(x - y - (cx - cy)) < 1 && x + y > cx + cy)) continue;
    out.push(c);
  }
  return out.sort((p, q) => q[0] + q[1] - (p[0] + p[1]) || Math.abs(p[0] - at[0]) - Math.abs(q[0] - at[0]))[0] || null;
}

// Math.hypot(x, y) to the bit, as V8 works it out (the larger one scaled to 1, the root of the sum of squares, scaled
// back), without the array the engine's own makes on every call: for the steps that run every frame.
function hypot(x, y) {
  const a = Math.abs(x),
    b = Math.abs(y);
  if (a === Infinity || b === Infinity) return Infinity;
  if (a !== a || b !== b) return NaN;
  const max = a > b ? a : b;
  if (max === 0) return 0;
  const p = a / max,
    q = b / max;
  return Math.sqrt(p * p + q * q) * max;
}

export const DogPlaces = { hidden, roamCells, path, drinkSpots, denCells, besideCell, hypot };
