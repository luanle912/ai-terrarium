// What each node of the draw graph (web/build-order.js, built.draw) draws in the frame (web/office-draw-walk.js),
// worked out once per scene, bake of the island (its prop sprites) and holiday tree, never per frame:
//   kind[i]  NODE_DRAW: nothing; its own pieces (own[i]: the bake's prop sprites, a holiday tree, a partition, a pot or
//            the shelf, each { z, g, o } by z); a wall strip (ShellPaint.strip); a rim (ShellPaint.rim); the frame's
//            entry
//            for it (a desk, a pantry piece, a kennel, the igloo, the big tree, a tile of the restroom or the smoking
//            corner: what that frame's loop pushed for it, as phase 1 merged it)
//   at       Map: what the frame's loops name a node by (an item id, or the scene's object for it: a desk of DESKS, a
//            pot of POTS, the shelf, a kennel of DOG_HOUSES, the igloo, the big tree's cell, the landmark's site, the
//            pavilion) -> its index: the node it is drawn as, or the node an overlay on it goes with
//   parts    Map: block item def id -> its tiles' node indexes in push order (the restroom's, the smoking corner's)
//   loose    the bake's sprites that stand on no node (the lawn's snowmen): { x, y, z, o }, drawn as actors
//   band     a wall strip's screen columns [c0, c1] (x - y), the outermost open to the side
//   ends     the walls' columns past an end a block stands at, drawn flat (web/shell-paint.js shellFlat)
//   run      a strip's first rim: the floor cells in front of the strip, stamped back after it (mask: those cells)
//   flat     what lies flat with no loop of its own (a rug of the kit): [{ id, z, o }], id its item's, o its painter
//            (web/office-draw-paint.js), drawn in the flat pass before anything stands
//   box      each node's box in frame px (web/draw-cull.js; scene.cull: the frame, the walls' height and lines, the
//            bake's k): what it draws, a node off the view skipped; a loose sprite's in loose[j].b
// A node no loop draws (no frame loop, no bake sprite, no wall: the kit's pieces, the new tables, a second bench, any
// later definition) is drawn by its catalogue painter: its own piece OWN.PAINT, o the item made once
// (office-draw-paint.js painted).
import { drawOfficePot, drawOfficeShelf } from './office-draw-fixtures.js';
import { shelfOf } from './office-instances.js';
import { onFloor, painted, zoneSignOf } from './office-draw-paint.js';
import { Rot } from './rot.js';
import { DrawCull } from './draw-cull.js';
import { FLOOR_Z, floorLift } from './office-scene.js';

export const NODE_DRAW = Object.freeze({ NONE: 0, OWN: 1, WALL: 2, RIM: 3, ENTRY: 4 });
// What one of a node's own pieces is: a bake sprite, a holiday tree, a partition, a pot plant, the shelf, an item drawn
// by its painter.
export const OWN = Object.freeze({ PROP: 0, TREE: 1, SEG: 2, POT: 3, SHELF: 4, PAINT: 5 });
// Items drawn by the bake's sprites; by the frame's own loops (the pantry's pieces too); hung on the office's walls
// and drawn with them (ShellPaint.strip, web/shell-paint.js).
const PROPS = new Set(['tree', 'bush', 'lamp', 'bench', 'pavilion']),
  ENTRY = new Set(['desk', 'block.kennel', 'block.smoking', 'block.restroom', 'igloo', 'event.big-tree']),
  BLOCKS = ['block.smoking', 'block.restroom'],
  // drawn elsewhere: the church by the landmark's sprites (its site), the stairs with the plinth, the blocker never,
  // the reindeer item as its reindeer (web/office-draw-critters.js, grazing round it)
  ELSEWHERE = new Set(['block.church', 'stairs', 'blocker', 'event.reindeer']);
const byZ = (p, q) => p.z - q.z;
// How far past a corner the columns go with the strip along y (tiles; past the walls' thickness, 0.35).
const CORNER = 0.5;
// A pot plant or the shelf, one of a node's own pieces: e.o is the pot ({ x, y, c, dz }, the middle of its cell, its
// colour index, and dz, how far below the office's floor (P) it stands: -FLOOR_Z off every floor, a lower floor's
// difference on one (floorLift, GĐ5 FW1 M5), none on the highest) or the shelf (shelfOf, where its item stands).
export function drawFixture({ box, rect }, th, e) {
  if (e.g === OWN.POT) drawOfficePot(box, rect, th, e.o.x, e.o.y, e.o.c, e.o.dz || 0);
  else drawOfficeShelf(box, th, e.o);
}

// draw: the scene's Draw, over grid (its walking grid); props: the bake's sprites; decor: the island's decor (a
// holiday tree draws it); held(d): a tree standing as the holiday's tree; scene: the scene's items (document order)
// and the objects its loops name things by ({ items, desks, pots, shelves, houses, igloo, tree, site, pavilions }).
export function staticDraw(draw, grid, props, decor, held, scene) {
  const nodes = draw.nodes,
    n = nodes.length,
    kind = new Uint8Array(n),
    own = new Array(n).fill(null),
    at = new Map(),
    last = new Map(),
    tiles = new Map(),
    used = new Set(),
    byId = new Map(scene.items.map(p => [p.it.id, p])),
    paintedIds = new Set(),
    paintOf = p => {
      const o = !p.it.hide && !ELSEWHERE.has(p.def.id) && painted(p, byId);
      return o && p.def.id === 'sign.zone' ? zoneSignOf(o) : o;
    };
  for (const p of props) {
    const key = p.x + ',' + p.y;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(p);
  }
  const add = (i, e) => (own[i] || (own[i] = [])).push(e);
  nodes.forEach((nd, i) => {
    if (nd.kind === 'wall' || nd.kind === 'door') return (kind[i] = NODE_DRAW.WALL);
    if (nd.kind === 'rim') return (kind[i] = NODE_DRAW.RIM);
    if (nd.kind === 'seg') {
      // a planter's edge draws nothing here (the planter is the pantry's piece)
      if (!nd.planter) (kind[i] = NODE_DRAW.OWN), add(i, { z: nd.z, g: OWN.SEG, o: nd.ref });
      return;
    }
    const { it, def } = nd.ref,
      id = def.id;
    last.set(it.id, i);
    if (ENTRY.has(id) || id.startsWith('pantry.')) return (kind[i] = NODE_DRAW.ENTRY), at.set(it.id, i);
    if (id === 'pot') {
      // (a pot on the lawn, off every floor, stands on the lawn's level: US-22; the floor as painted() reads it, the
      // scene's floor runs, so a scene adopted from elsewhere, whose grid has no FLOOR flags, draws as before)
      // (on a floor, that floor's own level: floorLift, GĐ5 FW1 M5)
      const dz = (onFloor(it.x, it.y) ? floorLift(it.x, it.y) : 0) - FLOOR_Z;
      add(i, {
        z: it.x + 0.5 + (it.y + 0.5),
        g: OWN.POT,
        o: { x: it.x + 0.5, y: it.y + 0.5, c: (it.c && it.c[0]) || 0, ...(dz ? { dz } : {}) },
      });
    } else if (id === 'shelf')
      add(i, { z: it.x + it.y, g: OWN.SHELF, o: { ...shelfOf(it.id, it.x, it.y), r: Rot.of(it, def) } });
    else if (nd.wing !== undefined) {
      // Independent partition wings (BuildOrder PART_WINGS): each wing node gets its own painted instance.
      const o = paintOf(nd.ref);
      if (o) {
        o.inst.wing = nd.wing;
        add(i, { z: nd.z, g: OWN.PAINT, o });
      }
    } else if (!PROPS.has(id) && def.layer !== 'mount' && !paintedIds.has(it.id)) {
      // (once per item, on its first node)
      paintedIds.add(it.id);
      const o = paintOf(nd.ref);
      if (o) add(i, { z: nd.z, g: OWN.PAINT, o });
    } else if (PROPS.has(id)) {
      const d = id === 'tree' && decor.find(d => d.kind === 'tree' && d.x === it.x && d.y === it.y);
      if (d && held(d)) add(i, { z: d.x + d.y + 0.5, g: OWN.TREE, o: d });
      for (const p of tiles.get(it.x + ',' + it.y) || []) {
        used.add(p);
        if (!(p.tree && d && held(d))) add(i, { z: p.z, g: OWN.PROP, o: p });
      }
      // no sprite of the bake on its tile (a second bench: the land's rest corner has one): its painter draws it
      if (!own[i] && !paintedIds.has(it.id)) {
        paintedIds.add(it.id);
        const o = paintOf(nd.ref);
        if (o) add(i, { z: nd.z, g: OWN.PAINT, o });
      }
    }
    if (own[i]) kind[i] = NODE_DRAW.OWN;
  });
  // a sprite on no item's tile goes with the item whose node holds its middle (the landmark on its block), drawn by
  // that item's last node; else it is drawn as an actor
  const loose = [],
    site = new Map();
  for (const p of props) {
    if (used.has(p)) continue;
    const cx = p.x + 0.5,
      cy = p.y + 0.5,
      nd = nodes.find(nd => nd.ref && nd.ref.it && cx >= nd.x0 && cx < nd.x1 && cy >= nd.y0 && cy < nd.y1);
    if (!nd) {
      loose.push({ x: cx, y: cy, z: p.z, o: p });
      continue;
    }
    const i = last.get(nd.ref.it.id);
    add(i, { z: p.z, g: OWN.PROP, o: p });
    if (kind[i] === NODE_DRAW.NONE) kind[i] = NODE_DRAW.OWN;
    site.set(p.x + ',' + p.y, i);
  }
  for (const list of own) if (list) list.sort(byZ);
  // what the frame's loops name things by
  // (and the items of the draw's own that the scene's list lacks: an event's, on a copy of a scene from elsewhere)
  const listed = new Set(scene.items),
    items = [...scene.items, ...new Set(nodes.map(n => n.ref).filter(p => p && p.it && !listed.has(p)))].filter(
      p => !p.it.hide,
    );
  const desks = scene.items.filter(p => p.def.limit === 'desk');
  scene.desks.forEach((d, k) => desks[k] && at.has(desks[k].it.id) && at.set(d, at.get(desks[k].it.id)));
  for (const o of scene.pots) {
    const p = items.find(p => p.def.id === 'pot' && p.it.x + 0.5 === o.x && p.it.y + 0.5 === o.y);
    if (p && last.has(p.it.id)) at.set(o, last.get(p.it.id));
  }
  for (const o of scene.shelves) if (last.has(o.id)) at.set(o, last.get(o.id));
  for (const h of scene.houses) {
    const p = items.find(p => p.def.id === 'block.kennel' && p.it.x === h.x && p.it.y === Math.floor(h.y));
    if (p && at.has(p.it.id)) at.set(h, at.get(p.it.id));
  }
  const one = (key, defId) => {
    const p = items.find(p => p.def.id === defId);
    if (key && p && last.has(p.it.id)) at.set(key, last.get(p.it.id));
  };
  one(scene.igloo, 'igloo');
  one(scene.tree, 'event.big-tree');
  // each pavilion of the island's list goes with its item, by id (the list is built from the items, web/build-land.js)
  for (const pv of scene.pavilions || []) if (last.has(pv.id)) at.set(pv, last.get(pv.id));
  if (scene.site) {
    const { at: a, lady } = scene.site;
    if (site.has(a[0] + ',' + a[1])) at.set(scene.site, site.get(a[0] + ',' + a[1]));
    if (site.has(lady[0] + ',' + lady[1])) at.set(lady, site.get(lady[0] + ',' + lady[1]));
  }
  const parts = new Map(),
    B = bands(nodes, kind),
    R = rims(draw, grid, kind);
  for (const id of BLOCKS) {
    const p = items.find(p => p.def.id === id),
      list = [];
    for (let k = 0; p && draw.pos.has(p.it.id + '#' + k); k++) list.push(draw.pos.get(p.it.id + '#' + k));
    parts.set(id, Int16Array.from(list));
  }
  return {
    draw,
    kind,
    own,
    at,
    parts,
    loose,
    inside: insides(draw, grid),
    // (the floor's paint, an aisle's line or a word, is the floor's: ShellPaint's bake)
    flat: scene.items
      .filter(p => p.def.layer === 'flat' && !p.def.id.startsWith('pantry.') && !p.def.id.startsWith('floor.'))
      .map(p => ({ id: p.it.id, z: p.it.x + p.it.y, o: paintOf(p), b: scene.cull ? flatBox(p, scene.cull) : null }))
      .filter(e => e.o),
    ...B,
    ...R,
    box: scene.cull ? cullBoxes(draw, kind, own, loose, B.band, R.run, scene.cull) : null,
  };
}

// Each node's box (web/draw-cull.js): its rectangle's; a wall strip's from the walls its columns reach; a rim's from
// the cells it stamps back; widened by its sprites (exact, at the bake's k; a lamp's pool, the pavilion's lantern round
// it) and a holiday tree. A loose sprite's box in its entry (b).
// what lies flat: its footprint either way round (flipped or not), TOP over it
function flatBox({ it, def }, f) {
  const [w, h] = def.size || [1, 1],
    n = Math.max(w, h);
  return Float64Array.of(
    (it.x - it.y - n) * f.TW + f.OX - DrawCull.ACTOR_HALF,
    (it.x + it.y) * f.TH + f.OY - DrawCull.TOP - f.lift,
    (it.x - it.y + n) * f.TW + f.OX + DrawCull.ACTOR_HALF,
    (it.x + it.y + 2 * n) * f.TH + f.OY + f.TH,
  );
}
const GLOW = 24,
  TREE_W = 40,
  TREE_UP = 120;
function cullBoxes(draw, kind, own, loose, band, run, f) {
  const box = DrawCull.boxes(draw, f),
    sprite = (o, out, i) => {
      const g = o.lamp >= 0 || o.lantern ? GLOW : 0;
      DrawCull.grow(
        out,
        i,
        o.dx / f.k - g,
        o.dy / f.k - g,
        (o.dx + o.img.width) / f.k + g,
        (o.dy + o.img.height) / f.k + g,
      );
    };
  draw.nodes.forEach((nd, i) => {
    if (kind[i] === NODE_DRAW.WALL) {
      if (f.lines) DrawCull.strip(f.lines, band[i * 2], band[i * 2 + 1], box, i, f);
      else DrawCull.always(box, i);
    } else if (kind[i] === NODE_DRAW.RIM && run[i]) {
      for (const [x0, y0, x1, y1] of run[i])
        DrawCull.grow(
          box,
          i,
          (x0 - y1) * f.TW + f.OX - 8,
          (x0 + y0) * f.TH + f.OY - f.lift - 8,
          (x1 - y0) * f.TW + f.OX + 8,
          (x1 + y1) * f.TH + f.OY + 8,
        );
    }
    for (const p of own[i] || []) {
      if (p.g === OWN.PROP) sprite(p.o, box, i);
      else if (p.g === OWN.TREE) {
        const sx = (p.o.x - p.o.y) * f.TW + f.OX,
          sy = (p.o.x + p.o.y + 1) * f.TH + f.OY;
        DrawCull.grow(box, i, sx - TREE_W, sy - TREE_UP, sx + TREE_W, sy + f.TH);
      }
    }
  });
  const one = new Float64Array(4);
  for (const l of loose) {
    (one[0] = one[1] = Infinity), (one[2] = one[3] = -Infinity);
    sprite(l.o, one, 0);
    l.b = Float64Array.from(one);
  }
  return box;
}

// The item each cell lies in (by grid index: its last-drawn root node standing on that cell, a block's tiles left out;
// -1 none): an actor there (on a chair, at the arcade, on the sofa) goes after it when its depth of today is at least
// the item's, as phase 1 merged it (web/office-draw-walk.js).
function insides(draw, grid) {
  const inside = new Int16Array(grid.w * grid.h).fill(-1);
  draw.nodes.forEach((n, i) => {
    if ((n.kind !== 'item' && n.kind !== 'part') || n.host || n.wall || n.blk !== undefined) return;
    for (let y = Math.floor(n.y0); y < n.y1; y++)
      for (let x = Math.floor(n.x0); x < n.x1; x++) {
        const c = grid.idx(x, y);
        if (c >= 0 && inside[c] < i) inside[c] = i;
      }
  });
  return inside;
}
// Each wall strip's screen columns (x - y), the leftmost and rightmost open (the walls' end faces and caps); where a
// block drawn a tile at a time stands at that end (the restroom's back wall goes on from the office's, drawn over its
// end), the columns past it are an end of their own (ends), drawn flat before that block draws its back wall.
function bands(nodes, kind) {
  const band = new Float64Array(nodes.length * 2),
    walls = [],
    ends = [];
  let lo = Infinity,
    hi = -Infinity;
  nodes.forEach((nd, i) => {
    if (kind[i] !== NODE_DRAW.WALL) return;
    walls.push(i);
    (band[i * 2] = nd.x0 - nd.y1), (band[i * 2 + 1] = nd.x1 - nd.y0);
    lo = Math.min(lo, band[i * 2]);
    hi = Math.max(hi, band[i * 2 + 1]);
  });
  const blocked = (x, y) => nodes.some(n => n.blk !== undefined && x >= n.x0 && x <= n.x1 && y >= n.y0 && y <= n.y1);
  // where a strip along x meets one along y at their corner (the back wall's start, the left wall's), the columns
  // just past it go with the one along y, whose pieces (the usage board's glow) reach a little round the corner
  for (const i of walls)
    for (const j of walls) {
      const a = nodes[i],
        b = nodes[j];
      if (a.y0 === a.y1 && b.x0 === b.x1 && a.x0 === b.x0 && a.y0 === b.y0) {
        band[i * 2] += CORNER;
        band[j * 2 + 1] += CORNER;
      }
    }
  for (const i of walls) {
    const nd = nodes[i];
    if (band[i * 2] === lo) blocked(nd.x0, nd.y1) ? ends.push([-Infinity, lo]) : (band[i * 2] = -Infinity);
    if (band[i * 2 + 1] === hi) blocked(nd.x1, nd.y0) ? ends.push([hi, Infinity]) : (band[i * 2 + 1] = Infinity);
  }
  return { band, ends };
}

// The floor cells in front of the rims, drawn after the strips they ride (the floor was drawn after the walls): each
// cell by the last-drawn rim run on it; run[i] (the first rim of a strip) the strip's cells as [x0, y0, x1, y1] boxes
// of cells, empty for the others; mask (by grid index) 1 on every such cell, which the flat pass leaves out.
function rims(draw, grid, kind) {
  const owner = new Int32Array(grid.w * grid.h).fill(-1),
    run = new Array(draw.nodes.length).fill(null),
    mask = new Uint8Array(grid.w * grid.h);
  // a rim run's cells: along x on an n edge, along y on a w edge
  const cells = (nd, f) => {
    for (let k = 0; k < Math.max(nd.x1 - nd.x0, nd.y1 - nd.y0); k++)
      f(nd.y0 === nd.y1 ? nd.x0 + k : nd.x0, nd.y0 === nd.y1 ? nd.y0 : nd.y0 + k);
  };
  draw.nodes.forEach((nd, i) => {
    if (kind[i] === NODE_DRAW.RIM && nd.host)
      cells(nd, (x, y) => {
        const c = grid.idx(x, y);
        if (c >= 0) owner[c] = i;
      });
  });
  draw.nodes.forEach((nd, i) => {
    if (kind[i] !== NODE_DRAW.WALL) return;
    const first = nd.kids.find(k => k.kind === 'rim');
    if (!first) return;
    const boxes = [];
    for (const k of nd.kids) {
      if (k.kind !== 'rim') continue;
      const at = draw.pos.get(k.id);
      cells(k, (x, y) => {
        const c = grid.idx(x, y);
        if (c < 0 || owner[c] !== at) return;
        mask[c] = 1;
        const b = boxes[boxes.length - 1];
        // contiguous along the strip: one box
        if (b && k.y0 === k.y1 && b[1] === y && b[2] === x) b[2] = x + 1;
        else if (b && k.x0 === k.x1 && b[0] === x && b[3] === y) b[3] = y + 1;
        else boxes.push([x, y, x + 1, y + 1]);
      });
    }
    run[draw.pos.get(first.id)] = boxes;
  });
  return { run, mask };
}
