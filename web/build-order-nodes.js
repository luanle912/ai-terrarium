// The draw order's nodes (web/build-order.js): the Node record, and the nodes of the shell (web/build-shell.js): a
// node per wall strip (a door's strip a door node) and a node per rim run, riding the strip on its edge. Pure.
// An actor's half width in screen columns (12 px wide).
const ACTOR = 0.375;

export function node(id, kind, r, z, ins, o = {}) {
  const [x0, y0, x1, y1] = r,
    tall = o.tall || false,
    over = o.over || 0,
    w = tall ? ACTOR : 0;
  const nd = { id, kind, x0, y0, x1, y1, z, tall, over, host: null, ref: o.ref || null, ins, kids: [], slot: 0 };
  // sib: a piece drawn as parts, its parts (web/build-order.js), else null; wing, core: a partition's wing, its number
  // and its cells' node (web/build-order.js), else undefined and null: every node has them, so the pair test of the
  // order reads nodes of one shape (a wing's own two fields made it a shape more, the order 3-4x slower after it)
  return Object.assign(nd, {
    c0: x0 - y1 - over - w,
    c1: x1 - y0 + over + w,
    doc: 0,
    solid: o.solid || [r],
    sib: null,
    wing: undefined,
    core: null,
  });
}
export const edgeKey = (x, y, side) => x + ',' + y + ',' + side;
export const lineRect = (x, y, side, n) => (side === 'n' ? [x, y, x + n, y] : [x, y, x, y + n]);
// The wall strips (shell.strips: cut at corners, crossings, style changes and round each door edge), each a node 'wall'
// or 'door' (ref: the strip). out: the nodes in the strips' order; edges: Map(edge key -> its strip's node), what a
// piece hung on a wall rides.
export function wallNodes(shell, ins) {
  const out = [],
    edges = new Map();
  for (const s of shell.strips) {
    const kind = s.door ? 'door' : 'wall',
      nd = node(kind + ':' + s.key, kind, lineRect(s.x, s.y, s.side, s.n), -Infinity, ins(), { tall: true, ref: s });
    out.push(nd);
    for (let k = 0; k < s.n; k++)
      edges.set(s.side === 'n' ? edgeKey(s.x + k, s.y, 'n') : edgeKey(s.x, s.y + k, 'w'), nd);
  }
  return { out, edges };
}

// The raised floors' back edges (shell.rims: runs along each line, cut where the strip on them changes), a node each
// (ref: the run); on a wall it rides that strip's node (strips: the nodes of wallNodes, in shell.strips' order).
export function rimNodes(shell, strips, ins) {
  return shell.rims.map(r => {
    const nd = node('rim:' + r.key, 'rim', lineRect(r.x, r.y, r.side, r.n), -Infinity, ins(), { ref: r });
    nd.host = r.strip >= 0 ? strips[r.strip] : null;
    return nd;
  });
}
