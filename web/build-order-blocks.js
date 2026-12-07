// The draw order's priorities (web/build-order.js): legacyZ, today's depth of each item, the tie rank, and the tiles
// of the two blocks phase 1 draws a piece at a time: the restroom (restroomItems, web/office-draw-restroom.js) and
// the smoking corner (smokingItems, web/office-draw-smoking.js) push
// many entries each, one per wall tile, stall, fitting, so people sort between them. Each is a node here: { z, r } in
// the order and with the z those loops push, r the rectangle [x0, y0, x1, y1] of what the entry draws (its boxes'
// footprint on the floor). Pure: the layouts come from the blocks' own logic, on the item's rectangle.
import { RestroomLogic } from './restroom-logic.js';
import { SmokeLogic } from './smoke-logic.js';
import { PantryItems } from './pantry-items.js';
import { Catalog } from './catalog.js';
import { Rot } from './rot.js';

// The walls' height (px), as LayoutBuild gives RestroomLogic.layout.
const WALL = 56;
const box = (x, y, w, h) => [x, y, x + w, y + h];

function restroom({ it, def }) {
  const L = RestroomLogic.layout({ x: it.x, y: it.y, w: def.size[0], h: def.size[1] }, WALL),
    X = L.x0,
    Y = L.y0,
    X1 = L.x1,
    F = L.front,
    out = [],
    push = (z, r) => out.push({ z, r });
  // the room walls, a tile at a time; the urinal screens; the front wall between the doorways; the east wall's tiles
  for (const [wx, wt] of [
    [L.walls.pantry.x, L.walls.pantry.t],
    [L.walls.split.x, L.walls.split.t],
  ])
    for (let y = Y; y < F; y++) push(wx + y + 0.3, box(wx, y, wt, 1));
  const sx = L.walls.pantry.x + L.walls.pantry.t;
  L.screens.forEach(s => push(X + s + 0.5, box(sx, s - 0.02, 0.38, 0.04)));
  const fw = L.walls.front,
    ew = L.walls.east;
  for (let x = X; x < ew.x; x = Math.floor(x) + 1)
    if (!L.doors.some(d => x >= d.x0 && x < d.x1)) {
      const xb = Math.min(Math.floor(x) + 1, ew.x);
      push(x + 0.5 + F, [x, fw.y, xb, fw.y + fw.t]);
    }
  const tiles = [[ew.y0, Y + 1]];
  for (let y = Y + 1; y < F; y++) tiles.push([y, y + 1]);
  tiles[tiles.length - 1][1] = ew.y1;
  for (const [ya, yb] of tiles) push(X1 + Math.max(ya, Y) + 0.4, [ew.x, ya, ew.x + ew.t, yb]);
  // the doors, the stalls, the vanities and what stands in the rooms and the lobby
  L.doors.forEach(d => push((d.x0 + d.x1) / 2 + F, [d.x0, fw.y, d.x1, fw.y + fw.t]));
  L.stalls.forEach(s => push(s.x0 + s.y1 + 0.1, [s.x0, s.y0, s.x1, s.y1]));
  for (const r of ['m', 'f']) {
    const v = L.vanities[r];
    push((r === 'm' ? L.walls.pantry.x : L.walls.split.x) + F - 1 + 0.4, [v.x0, v.y0, v.x1, v.y1]);
  }
  const [bx, by] = L.bin;
  push(bx + by, box(bx - 0.1, by - 0.1, 0.2, 0.2));
  const v = L.vanities.f;
  push(v.x0 + 0.2 + v.dryer, box(v.x0 + 0.07, v.dryer - 0.09, 0.18, 0.18));
  const m = L.makeup;
  push(X + 3 + m.y1 - 0.2, [m.x0, m.y0, m.x1, m.y1]);
  const [tx, ty] = m.stool,
    I = PantryItems.I;
  push(tx + ty, box(tx - 0.2, ty - 0.2, ...I.stool.size));
  for (const [px, py] of [L.plants.m, L.plants.f, L.plants.lobby])
    push(px + py, box(px - 0.25, py - 0.25, ...I.potplant.size));
  const b = L.lobby.bench;
  push((b.x0 + b.x1) / 2 + b.y1, [b.x0, b.y0, b.x1, b.y1]);
  const [nx, ny] = L.lobby.sanitizer;
  push(nx + ny + 0.2, box(nx - 0.09, ny - 0.09, 0.18, 0.18));
  const [ox, oy] = L.lobby.totem;
  push(ox + oy, box(ox - 0.4, oy - 0.03, 0.8, 0.06));
  return out;
}

function smoking({ it, def }) {
  const S = SmokeLogic.layout({ x: it.x, y: it.y, w: def.size[0], h: def.size[1] }),
    X = S.x,
    Y = S.y,
    Z = X + Y,
    out = [],
    push = (z, r) => out.push({ z, r });
  // the pavers, the trough a tile at a time, the bench, the pergola's two front posts, its back post with the vine,
  // its beams, the ash bin, the extinguisher by the entrance, the sign
  push(-1, box(X, Y, 4, 4));
  for (const r of [0, 1, 2])
    push(Z + 1.8 + r, [X + 0.1, Y + (r === 0 ? 0.1 : r), X + 0.55, Y + (r === 2 ? 2.9 : r + 1)]);
  push(Z + 2, box(X + 1.3, Y + 0.06, 2.5, 0.56));
  for (const x of [1.0, 3.83]) push(X + x + Y + 0.12, box(X + x, Y, 0.12, 0.12));
  push(Z + 2.08, box(X + 1.0, Y + 1.0, 0.12, 0.12));
  push(Z + 2.1, box(X + 0.9, Y, 3.15, 1.1));
  push(Z + 4.1, box(X + 2.15, Y + 1.45, 0.26, 0.26));
  push(Z + 4.05, [X + 0.06, Y + 2.9, X + 0.32, Y + 3.8]);
  push(Z + 5.85, [X + 1.75, Y + 3.7, X + 2.4, Y + 3.78]);
  return out;
}

export const BlockTiles = { 'block.restroom': restroom, 'block.smoking': smoking };

// ---- legacyZ: the z phase 1's frame pushes per item (web/office-draw*.js, web/sky-island.js renderProps) ----
// z = x + y + PLUS[d]: renderProps (bush, tree +0.5; lamp, bench, pavilion +1), the pots (cell middle), the shelf,
// deskWorkstation (+1.5), the igloo (bearItems, +2), the kennels (h.x + X1 + h.y + HW, h.y the cell's middle), the
// restroom (its first and smallest push: X + Y + 0.3), the cathedral (SITE.z, 4 past its cell), the big tree
// (TREE_AT, the 2 x 2's middle, + 0.02). FIXED: the smoking corner's first and smallest push (its pavers, -1).
// prettier-ignore
const PLUS = { 'tree': 0.5, 'bush': 0.5, 'lamp': 1, 'bench': 1, 'pavilion': 1, 'shelf': 0, 'igloo': 2,
  'block.church': 4, 'block.restroom': 0.3 };
const FIXED = { 'block.smoking': -1 };
// Not in the sorted list today: the stairs are drawn with the plinth, under everything; the blocker draws nothing;
// the low decor and the scenery are in the island's bake, a hung piece is drawn with its wall, the floor's paint (an
// aisle's line, a word) with the floor.
const NONE = new Set(['stairs', 'blocker', 'floor.aisle', 'floor.word']);
const near = v => Math.round(v * 1e9) / 1e9;

// The pantry's pieces by PantryItems.depths, exactly as web/office-draw-items.js pantryOf feeds it.
function pantryZ(items) {
  const byId = new Map(items.map(p => [p.it.id, p])),
    list = items.filter(p => p.def.id.startsWith('pantry.') && !p.it.hide);
  const rows = list.map(({ it, def }) => {
    const [nx, ny] = it.nudge || [0, 0],
      on = (it.on || []).map(id => byId.get(id)).filter(Boolean);
    return [def.id.slice(7), near(it.x + nx - 20), it.y + ny, on.length ? Math.max(...on.map(h => h.def.height)) : 0];
  });
  const Z = PantryItems.depths(rows);
  return new Map(list.map((p, i) => [p.it.id, Z[i]]));
}

function legacyZ(items) {
  const pantry = pantryZ(items);
  return ({ it, def }) => {
    const d = def.id,
      { x, y } = it;
    if (it.hide || it.at || NONE.has(d) || def.layer === 'low' || def.layer === 'scenery') return null;
    if (pantry.has(it.id)) return pantry.get(it.id);
    if (d in FIXED) return FIXED[d];
    if (d === 'desk') return x + y + 1.5;
    if (d === 'pot') return x + 0.5 + (y + 0.5);
    if (d === 'block.kennel') return x + 0.9 + (y + 0.5) + 0.36;
    if (d === 'event.big-tree') return x + 0.5 + (y + 1) + 0.02;
    if (d in PLUS) return x + y + PLUS[d];
    // no loop draws it today: its rectangle's middle
    const f = Catalog.footprint(def, Rot.of(it, def));
    return x + y + (f.w + f.h) / 2;
  };
}
// Ties at an equal z keep today's push order: renderProps (pavilion, lamps, bench, bushes, trees), the desks, the
// partitions, the frame's middle groups (pantry, smoking, kennels, big tree, restroom), the pots, the shelf, the rest.
// prettier-ignore
const RANK = { 'pavilion': 0, 'lamp': 1, 'bench': 2, 'bush': 3, 'tree': 4, 'desk': 20, 'block.smoking': 41,
  'block.kennel': 42, 'event.big-tree': 44, 'block.restroom': 45, 'pot': 50, 'shelf': 60 };
const rankOf = d => RANK[d] ?? (d.startsWith('pantry.') ? 40 : 70);

// The '#' cells of an item clipped to r (its whole rectangle, or a part's); r itself when none falls in it.
function solidOf({ it, def }, r) {
  const out = [];
  for (const [dx, dy, ch] of Catalog.footprint(def, Rot.of(it, def)).cells) {
    const a = Math.max(it.x + dx, r[0]),
      b = Math.max(it.y + dy, r[1]),
      c = Math.min(it.x + dx + 1, r[2]),
      d = Math.min(it.y + dy + 1, r[3]);
    if (ch === '#' && a < c && b < d) out.push([a, b, c, d]);
  }
  return out.length ? out : [r];
}

// The cells of each block drawn a tile at a time (inBlock: its index by grid.idx, -1 off them) and its tiles' places
// and z (tiles: [{ pos, z }]), what actorSlot reads.
function blockCells(blocks, grid, pos) {
  const inBlock = new Int16Array(grid.w * grid.h).fill(-1);
  blocks.forEach(({ p: { it, def } }, b) => {
    for (let x = it.x; x < it.x + def.size[0]; x++)
      for (let y = it.y; y < it.y + def.size[1]; y++) if (grid.idx(x, y) >= 0) inBlock[grid.idx(x, y)] = b;
  });
  const tiles = blocks.map(({ own }) => ({ pos: Int16Array.from(own, n => pos.get(n.id)), z: own.map(n => n.z) }));
  return { inBlock, tiles };
}

export { legacyZ, rankOf, solidOf, blockCells };
