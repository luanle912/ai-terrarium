// What the editor's pure edits (web/layout-ops.js, web/layout-ops-shell.js) share: the refusal (OpError, its codes) and
// the ids. Pure: no office-scene, no React, no document; the server may import it.
//   OpError           what an edit refuses throws: { code, message }; CODES lists the codes and why
//   refuse(code, why) throws it
//   freshId(doc, taken, from)  ['i' + n, n + 1]: the first n from `from` (else nextId, else 1) no item or path holds;
//                     taken (takenIds(doc)) gets the id
//   overMax(doc, ds)  refuses limit.item when adding the definitions ds (one entry per new item) takes one past its max
//   cellOk(v)         a whole cell within ±LIMITS.CELL
import { Catalog } from './catalog.js';
import { LayoutSchema } from './layout-schema.js';

const { CELL } = LayoutSchema.LIMITS;
const CODES = Object.freeze({
  'def.unknown': 'no catalogue definition has this d',
  'def.fixed': 'the definition is not movable (or not placeable) in this phase',
  'item.unknown': 'the document has no item (or path) with this id',
  'top.host': 'a top piece stands in a slot of a host with a surface, never on a cell; nothing else stands on another',
  'top.full': 'the host has no free slot for the piece (or the slot asked for is held)',
  'top.alone': 'a top piece moves by cells only with its hosts (alone it moves into a slot: moveOn)',
  'top.split': 'a piece stands on two hosts, one moved and one not',
  'top.place': 'a top piece in a slot (on + slot, no x, y) has no cell to move by: it moves with its host',
  range: `a cell outside ±${CELL}`,
  'limit.item': "more of this definition than its max (Catalog.maxOf; LayoutRules' limit.item)",
  value: 'a value the document cannot hold (or an item on an edge asked to move by cells: moveMount)',
  'patch.key': 'setItem sets f, r, c, s and o only',
  'size.same': 'the island is already that size',
  'reset.kind': "reset is 'default' or 'blank'",
  'edge.door': 'a wall drawn over a door edge: the door is moved or removed first',
  'door.wall': "a door goes only into an edge of a wall of kind 'wall' (no door there yet)",
  'mount.wall': "a hung piece goes only on edges of a wall of kind 'wall', none of them a door",
  'mount.side': "a piece that hangs on one side only (the wall decor: a back wall's) goes on no other",
  rect: `a rectangle is [x0, y0, x1, y1], whole cells, x0 < x1, y0 < y1, within ±${CELL}`,
  'zone.cell': 'the cell is in no work zone (no floor, or a zone with no desk)',
});

class OpError extends Error {
  constructor(code, why) {
    super(`${code}: ${why || CODES[code]}`);
    this.name = 'OpError';
    this.code = code;
  }
}
const refuse = (code, why) => {
  throw new OpError(code, why);
};

const cellOk = v => Number.isInteger(v) && Math.abs(v) <= CELL;

function freshId(doc, taken, from) {
  let n = Number.isInteger(from) ? from : Number.isInteger(doc.nextId) ? doc.nextId : 1;
  while (taken.has('i' + n)) n++;
  taken.add('i' + n);
  return ['i' + n, n + 1];
}
const takenIds = doc => new Set([...doc.items.map(it => it.id), ...(doc.paths || []).map(p => p.id)]);

function overMax(doc, ds) {
  const size = doc.size;
  const n = new Map();
  for (const d of ds) n.set(d, (n.get(d) || 0) + 1);
  for (const it of doc.items) if (n.has(it.d)) n.set(it.d, n.get(it.d) + 1);
  for (const [d, k] of n)
    if (k > Catalog.maxOf(d, size)) refuse('limit.item', `${k} of ${d}, over its max ${Catalog.maxOf(d, size)}`);
}

export const LayoutOpBase = { OpError, CODES, refuse, cellOk, freshId, takenIds, overMax };
