// Pure 4-direction isometric rotation math (docs/specs/2026-12-05-asset-4dir-rotation-design.md §1-§2).
// Pure: no DOM, no canvas, so the page, the server and the hub load the same transforms.
// Clockwise (CW) screen order of grid unit vectors:
//   +x = 'se' (+16, +8), +y = 'sw' (-16, +8), -x = 'nw' (-16, -8), -y = 'ne' (+16, -8).
// Anchor stays at the top-north grid corner (it.x, it.y) of the rotated bounding box (W', H').

const DIRS = Object.freeze(['sw', 'nw', 'ne', 'se']);
const VECS = Object.freeze({
  sw: Object.freeze([0, 1]),
  nw: Object.freeze([-1, 0]),
  ne: Object.freeze([0, -1]),
  se: Object.freeze([1, 0]),
});

const norm = r => (Number.isInteger(r) ? ((r % 4) + 4) % 4 : 0);

// How many distinct r states a definition supports (1, 2 or 4).
// Edge-mounted items (layer 'mount' without onCells) orient via `at: 'x,y,n|w'`, so their r is always 0.
function modes(def) {
  if (!def) return 4;
  if (def.layer === 'mount' && !def.onCells) return 1;
  if (def.rot === 1 || def.rot === 2 || def.rot === 4) return def.rot;
  if (def.flip === 'mirror') return 4;
  if (def.flip === 'kit') return 2;
  return 1;
}

function clamp(r, def) {
  if (!Number.isInteger(r)) return 0;
  const k = ((r % 4) + 4) % 4;
  const m = modes(def);
  if (m === 1) return 0;
  return m === 2 ? k & 1 : k;
}

// The old mirror flip swapped x and y: the facing it gave a piece whose front was face0 (sw <-> se, nw <-> ne).
const MIRROR = Object.freeze({ sw: 'se', se: 'sw', nw: 'ne', ne: 'nw' });

// Effective rotation 0..3 of a layout item `it` (with its catalogue `def`):
// prefers a valid integer `it.r`; falls back to legacy `it.f === 1` (spec §2, ruling C4): rot=4 -> the turn whose
// facing is the old mirror's, MIRROR[face0] (sw -> 3, nw -> 1, se -> 1, ne -> 3; no face0 reads as sw), rot=2 -> 1,
// rot=1 -> 0.
function of(it, def) {
  if (!it) return 0;
  if (Number.isInteger(it.r) && it.r >= 0 && it.r <= 3) return clamp(it.r, def);
  if (it.f === 1) {
    const m = modes(def);
    if (m === 4) {
      const f0 = MIRROR[def?.face0] ? def.face0 : 'sw';
      return (DIRS.indexOf(MIRROR[f0]) - DIRS.indexOf(f0) + 4) % 4;
    }
    if (m === 2) return 1;
  }
  return 0;
}

function next(r, def, step = 1) {
  const m = modes(def);
  if (m === 1) return 0;
  const cur = clamp(r, def);
  const s = Number.isInteger(step) ? step : 1;
  return (((cur + s) % m) + m) % m;
}

const inv = r => (4 - norm(r)) % 4;

const size = (w, h, r) => (norm(r) & 1 ? [h, w] : [w, h]);

function cell(w, h, r, dx, dy) {
  const k = norm(r);
  if (k === 1) return [h - 1 - dy, dx];
  if (k === 2) return [w - 1 - dx, h - 1 - dy];
  if (k === 3) return [dy, w - 1 - dx];
  return [dx, dy];
}

function pt(w, h, r, px, py) {
  const k = norm(r);
  if (k === 1) return [h - py, px];
  if (k === 2) return [w - px, h - py];
  if (k === 3) return [py, w - px];
  return [px, py];
}

function rect(w, h, r, rx, ry, rw, rh) {
  const k = norm(r);
  if (k === 1) return [h - ry - rh, rx, rh, rw];
  if (k === 2) return [w - rx - rw, h - ry - rh, rw, rh];
  if (k === 3) return [ry, w - rx - rw, rh, rw];
  return [rx, ry, rw, rh];
}

function mask(rows, r) {
  const k = norm(r);
  if (k === 0) return rows.slice();
  const h = rows.length;
  const w = h ? rows[0].length : 0;
  const [W, H] = size(w, h, k);
  const grid = Array.from({ length: H }, () => new Array(W));
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const [nx, ny] = cell(w, h, k, x, y);
      grid[ny][nx] = row[x];
    }
  }
  return grid.map(row => row.join(''));
}

function facing(r, face0 = 'sw') {
  if (!face0) return null;
  const i = DIRS.indexOf(face0);
  if (i < 0) return null;
  return DIRS[(i + norm(r)) % 4];
}

function frontVec(r, face0 = 'sw') {
  const dir = facing(r, face0);
  return dir ? VECS[dir] : null;
}

function isBack(r, face0 = 'sw') {
  const dir = facing(r, face0);
  return dir === 'nw' || dir === 'ne';
}

// Whether turn r sends direction dir to the other side of the screen (sw and nw point left, ne and se right). A
// person's pose art reaches to the right; one who looks dir at r = 0 is drawn mirrored round their own column at r
// when this holds (web/build-spots.js placed: their arms then reach the side they look, as the old flip's did).
const LEFT = Object.freeze({ sw: true, nw: true, ne: false, se: false });
function crosses(r, dir = 'sw') {
  const d = facing(r, dir);
  return !!d && LEFT[d] !== LEFT[dir];
}

const backX = r => {
  const k = norm(r);
  return k === 2 || k === 3;
};

const backY = r => {
  const k = norm(r);
  return k === 1 || k === 2;
};

export const Rot = {
  DIRS,
  of,
  clamp,
  next,
  inv,
  size,
  cell,
  pt,
  rect,
  mask,
  facing,
  frontVec,
  isBack,
  crosses,
  backX,
  backY,
};
